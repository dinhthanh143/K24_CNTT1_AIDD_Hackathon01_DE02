package com.lenshub.service;

import com.lenshub.dto.CreateRentalRequest;
import com.lenshub.dto.ExtendRentalResponse;
import com.lenshub.dto.ReturnReportResponse;
import com.lenshub.model.RentalExtension;
import com.lenshub.repository.RentalExtensionRepository;
import com.lenshub.exception.ApiException;
import com.lenshub.model.Device;
import com.lenshub.model.DeviceCategory;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import com.lenshub.model.Rental;
import com.lenshub.model.RentalStatus;
import com.lenshub.repository.DeviceRepository;
import com.lenshub.repository.RentalRepository;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class RentalService {
  public static final int MAX_RENTAL_DAYS = 14;
  private static final List<RentalStatus> ACTIVE_STATUSES = List.of(RentalStatus.RESERVED, RentalStatus.PICKED_UP);

  private final RentalRepository rentalRepository;
  private final DeviceRepository deviceRepository;
  private final RentalExtensionRepository extensionRepository;
  private final String configuredToday;

  public RentalService(
      RentalRepository rentalRepository,
      DeviceRepository deviceRepository,
      RentalExtensionRepository extensionRepository,
      @Value("${lenshub.today:2026-12-21}") String configuredToday) {
    this.rentalRepository = rentalRepository;
    this.deviceRepository = deviceRepository;
    this.extensionRepository = extensionRepository;
    this.configuredToday = configuredToday;
  }

  public LocalDate getToday() {
    return LocalDate.parse(configuredToday);
  }

  public LocalDate parseStrictDate(String rawDate, String fieldName) {
    if (rawDate == null || !rawDate.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must be a valid YYYY-MM-DD date");
    }
    try {
      return LocalDate.parse(rawDate);
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " is not a valid calendar date");
    }
  }

  /** Both periods include their first and last day. */
  public static boolean periodsOverlap(LocalDate startA, LocalDate endA, LocalDate startB, LocalDate endB) {
    return !startA.isAfter(endB) && !startB.isAfter(endA);
  }

  public List<Device> listDevices() {
    return deviceRepository.findAllByOrderByIdAsc();
  }

  public List<Rental> listRentals(String statusFilter, String categoryFilter, String dateFilter) {
    RentalStatus status = null;
    if (statusFilter != null && !statusFilter.isEmpty()) {
      try {
        status = RentalStatus.valueOf(statusFilter);
      } catch (IllegalArgumentException ex) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid status filter");
      }
    }

    DeviceCategory category;
    try {
      category = categoryFilter == null || categoryFilter.isEmpty()
          ? null : DeviceCategory.valueOf(categoryFilter);
    } catch (IllegalArgumentException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid category filter");
    }
    List<Rental> rentals = rentalRepository.findAllByOrderByIdAsc();
    if (category != null) {
      rentals = rentals.stream().filter(r -> r.getDevice().getCategory() == category).toList();
    }
    if (status != null) {
      final RentalStatus targetStatus = status;
      rentals = rentals.stream().filter(r -> r.getStatus() == targetStatus).toList();
    }
    if (dateFilter != null && !dateFilter.isEmpty()) {
      final LocalDate targetDate = parseStrictDate(dateFilter, "date");
      rentals = rentals.stream()
          .filter(r -> !r.getStartDate().isAfter(targetDate) && !r.getEndDate().isBefore(targetDate))
          .toList();
    }
    return rentals;
  }

  private boolean hasConflict(Long deviceId, LocalDate start, LocalDate end) {
    return rentalRepository.findByDeviceIdAndStatusIn(deviceId, ACTIVE_STATUSES).stream()
        .anyMatch(other -> periodsOverlap(start, end, other.getStartDate(), other.getEndDate()));
  }

  @Transactional(isolation = Isolation.READ_COMMITTED)
  public ExtendRentalResponse extendRental(Long id, String rawEndDate) {
    LocalDate newEndDate = parseStrictDate(rawEndDate, "newEndDate");
    Rental rental = lockRental(id);
    LocalDate oldEndDate = rental.getEndDate();
    long addedDays = ChronoUnit.DAYS.between(oldEndDate, newEndDate);
    if (addedDays < 1 || addedDays > 7) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Extension must add between 1 and 7 days");
    }
    if (!ACTIVE_STATUSES.contains(rental.getStatus()) || oldEndDate.isBefore(getToday())
        || rental.getExtensionCount() >= 2) {
      throw new ApiException(HttpStatus.CONFLICT, "Rental cannot be extended");
    }
    if (hasConflict(rental.getDevice().getId(), oldEndDate.plusDays(1), newEndDate)) {
      throw new ApiException(HttpStatus.CONFLICT, "Device is already rented in the extra days");
    }
    long rate = rental.getDevice().getDailyRate();
    long priceTenths = rate * (10 * Math.min(3, addedDays) + 8 * Math.max(0, addedDays - 3));
    int fee = checkedAmount((priceTenths + 5) / 10);
    rental.setExtensionFee(checkedAmount((long) rental.getExtensionFee() + fee));
    rental.setEndDate(newEndDate);
    rental.setExtensionCount(rental.getExtensionCount() + 1);
    extensionRepository.save(new RentalExtension(id, oldEndDate, newEndDate, (int) addedDays, fee, getToday()));
    return new ExtendRentalResponse(rental, fee, extensionRepository.findByRentalIdOrderByIdAsc(id));
  }

  public List<RentalExtension> listExtensions(Long id) {
    findRental(id);
    return extensionRepository.findByRentalIdOrderByIdAsc(id);
  }

  private static int checkedAmount(long amount) {
    if (amount > Integer.MAX_VALUE) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Amount exceeds supported range");
    }
    return (int) amount;
  }

  @Transactional(isolation = Isolation.READ_COMMITTED)
  public Rental returnRental(Long id, int damageFee) {
    Rental rental = lockRental(id);
    if (rental.getStatus() != RentalStatus.PICKED_UP) {
      throw new ApiException(HttpStatus.CONFLICT, "Only picked-up rentals can be returned");
    }
    LocalDate today = getToday();
    long lateDays = Math.max(0, ChronoUnit.DAYS.between(rental.getEndDate(), today));
    long rate = rental.getDevice().getDailyRate();
    long lateFeeTwice = rate * (Math.min(lateDays, 2) + 2 * Math.max(0, lateDays - 2));
    int lateFee = (int) Math.min(rental.getDeposit(), (lateFeeTwice + 1) / 2);
    long amountDue = (long) lateFee + damageFee;
    rental.setLateFee(lateFee);
    rental.setDamageFee(damageFee);
    rental.setRefundAmount((int) Math.max(0, rental.getDeposit() - amountDue));
    rental.setExtraCharge((int) Math.max(0, amountDue - rental.getDeposit()));
    rental.setStatus(RentalStatus.RETURNED);
    rental.setReturnedDate(today);
    return rental;
  }

  public ReturnReportResponse getReturnReport(String rawFrom, String rawTo) {
    LocalDate from = parseStrictDate(rawFrom, "from");
    LocalDate to = parseStrictDate(rawTo, "to");
    if (from.isAfter(to)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "from cannot be after to");
    }
    List<Rental> rentals = rentalRepository.findByStatusAndReturnedDateBetween(RentalStatus.RETURNED, from, to);
    long lateCount = rentals.stream()
        .filter(rental -> rental.getReturnedDate().isAfter(rental.getEndDate()))
        .count();
    long revenue = rentals.stream()
        .mapToLong(rental -> (long) rental.getRentalFee() + rental.getExtensionFee()
            + rental.getLateFee() + rental.getDamageFee())
        .sum();
    int lateRate = rentals.isEmpty() ? 0 : (int) Math.round(100.0 * lateCount / rentals.size());
    return new ReturnReportResponse(rentals.size(), lateCount, lateRate, revenue);
  }

  private Rental lockRental(Long id) {
    Long deviceId = rentalRepository.findDeviceId(id)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Rental not found"));
    lockDevice(deviceId);
    return findRental(id);
  }

  private Rental findRental(Long id) {
    return rentalRepository.findById(id)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Rental not found"));
  }

  private Device lockDevice(Long id) {
    return deviceRepository.findByIdForUpdate(id)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Device not found"));
  }

  @Transactional(isolation = Isolation.READ_COMMITTED)
  public Rental pickUpRental(Long id) {
    Rental rental = lockRental(id);
    if (rental.getStatus() != RentalStatus.RESERVED
        || getToday().isBefore(rental.getStartDate()) || getToday().isAfter(rental.getEndDate())) {
      throw new ApiException(HttpStatus.CONFLICT, "Pickup requires a reserved rental in its rental period");
    }
    rental.setStatus(RentalStatus.PICKED_UP);
    return rental;
  }

  @Transactional(isolation = Isolation.READ_COMMITTED)
  public Rental createRental(CreateRentalRequest request) {
    if (request == null || request.getCustomerName() == null || request.getCustomerName().isBlank()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "customerName is required");
    }
    if (request.getDeviceId() == null) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "deviceId is required");
    }
    Device device = lockDevice(request.getDeviceId());
    LocalDate startDate = parseStrictDate(request.getStartDate(), "startDate");
    LocalDate endDate = parseStrictDate(request.getEndDate(), "endDate");
    if (startDate.isBefore(getToday())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "startDate cannot be in the past");
    }
    if (endDate.isBefore(startDate)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "endDate cannot be before startDate");
    }
    long days = ChronoUnit.DAYS.between(startDate, endDate) + 1;
    if (days > MAX_RENTAL_DAYS) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "A rental lasts at most 14 days");
    }
    if (hasConflict(device.getId(), startDate, endDate)) {
      throw new ApiException(HttpStatus.CONFLICT, "Device is already rented in this period");
    }

    Rental rental = new Rental();
    rental.setDevice(device);
    rental.setCustomerName(request.getCustomerName().trim());
    rental.setStartDate(startDate);
    rental.setEndDate(endDate);
    rental.setRentalFee(checkedAmount(days * device.getDailyRate()));
    rental.setDeposit(device.getDeposit());
    rental.setStatus(RentalStatus.RESERVED);
    return rentalRepository.save(rental);
  }
}
