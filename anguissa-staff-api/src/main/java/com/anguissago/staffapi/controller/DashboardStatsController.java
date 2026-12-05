package com.anguissago.staffapi.controller;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.dto.DashboardStatsResponseDto;
import com.anguissago.staffapi.service.DashboardStatsService;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardStatsController {

    private final DashboardStatsService dashboardStatsService;

    public DashboardStatsController(DashboardStatsService dashboardStatsService) {
        this.dashboardStatsService = dashboardStatsService;
    }

    @GetMapping("/stats")
    public ResponseEntity<DashboardStatsResponseDto> getStats() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(dashboardStatsService.getStats());
    }
}
