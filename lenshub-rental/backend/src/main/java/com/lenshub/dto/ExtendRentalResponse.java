package com.lenshub.dto;

import com.lenshub.model.Rental;
import com.lenshub.model.RentalExtension;
import java.util.List;

public record ExtendRentalResponse(Rental rental, int fee, List<RentalExtension> history) {}
