package com.lenshub.controller;

import com.lenshub.dto.CreateRentalRequest;
import com.lenshub.dto.ExtendRentalRequest;
import com.lenshub.dto.ExtendRentalResponse;
import com.lenshub.dto.ReturnReportResponse;
import com.lenshub.exception.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.lenshub.model.RentalExtension;
import com.lenshub.model.Rental;
import com.lenshub.service.RentalService;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/rentals")
public class RentalController {
  private final RentalService rentalService;

  public RentalController(RentalService rentalService) {
    this.rentalService = rentalService;
  }

  @GetMapping
  public Map<String, List<Rental>> listRentals(
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String category,
      @RequestParam(required = false) String date) {
    return Map.of("rentals", rentalService.listRentals(status, category, date));
  }

  @GetMapping("/return-report")
  public ReturnReportResponse getReturnReport(@RequestParam(required = false) String from,
      @RequestParam(required = false) String to) {
    return rentalService.getReturnReport(from, to);
  }

  @PostMapping("/{id}/return")
  public Map<String, Rental> returnRental(@PathVariable Long id, @RequestBody(required = false) JsonNode request) {
    int damageFee = 0;
    if (request != null) {
      JsonNode fee = request.get("damageFee");
      if (!request.isObject() || (fee != null && (!fee.isIntegralNumber() || !fee.canConvertToInt() || fee.intValue() < 0))) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "damageFee must be a non-negative integer");
      }
      if (fee != null) {
        damageFee = fee.intValue();
      }
    }
    return Map.of("rental", rentalService.returnRental(id, damageFee));
  }

  @GetMapping("/{id}/extensions")
  public Map<String, List<RentalExtension>> listExtensions(@PathVariable Long id) {
    return Map.of("history", rentalService.listExtensions(id));
  }

  @PostMapping("/{id}/extend")
  public ExtendRentalResponse extendRental(@PathVariable Long id, @RequestBody ExtendRentalRequest request) {
    return rentalService.extendRental(id, request.newEndDate());
  }

  @PostMapping("/{id}/pickup")
  public Map<String, Rental> pickUpRental(@PathVariable Long id) {
    return Map.of("rental", rentalService.pickUpRental(id));
  }

  @PostMapping
  public ResponseEntity<Map<String, Rental>> createRental(@RequestBody CreateRentalRequest request) {
    Rental created = rentalService.createRental(request);
    return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("rental", created));
  }
}
