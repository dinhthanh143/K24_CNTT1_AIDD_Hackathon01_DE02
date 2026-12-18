package com.lenshub.model;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
@Table(name = "rental_extensions")
public class RentalExtension {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "rental_id", nullable = false)
  private Long rentalId;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "rental_id", insertable = false, updatable = false,
      foreignKey = @ForeignKey(name = "fk_rental_extensions_rental"))
  private Rental rental;

  @Column(nullable = false)
  private LocalDate oldEndDate;

  @Column(nullable = false)
  private LocalDate newEndDate;

  @Column(nullable = false)
  private int addedDays;

  @Column(nullable = false)
  private int fee;

  @Column(nullable = false)
  private LocalDate createdDate;

  protected RentalExtension() {}

  public RentalExtension(Long rentalId, LocalDate oldEndDate, LocalDate newEndDate, int addedDays,
      int fee, LocalDate createdDate) {
    this.rentalId = rentalId;
    this.oldEndDate = oldEndDate;
    this.newEndDate = newEndDate;
    this.addedDays = addedDays;
    this.fee = fee;
    this.createdDate = createdDate;
  }

  public Long getId() { return id; }
  public Long getRentalId() { return rentalId; }
  public LocalDate getOldEndDate() { return oldEndDate; }
  public LocalDate getNewEndDate() { return newEndDate; }
  public int getAddedDays() { return addedDays; }
  public int getFee() { return fee; }
  public LocalDate getCreatedDate() { return createdDate; }
}
