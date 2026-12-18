package com.lenshub.dto;

public record ReturnReportResponse(int returnedCount, long lateCount, int lateRate, long revenue) {}
