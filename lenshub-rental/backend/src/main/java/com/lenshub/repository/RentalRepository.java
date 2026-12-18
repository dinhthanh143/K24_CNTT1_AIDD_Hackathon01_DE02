package com.lenshub.repository;

import com.lenshub.model.Rental;
import com.lenshub.model.RentalStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RentalRepository extends JpaRepository<Rental, Long> {
  List<Rental> findAllByOrderByIdAsc();

  @Query("select r.device.id from Rental r where r.id = :id")
  Optional<Long> findDeviceId(@Param("id") Long id);

  List<Rental> findByDeviceIdAndStatusIn(Long deviceId, List<RentalStatus> statuses);
}
