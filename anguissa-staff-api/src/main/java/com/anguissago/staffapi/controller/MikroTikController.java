package com.anguissago.staffapi.controller;

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.service.MikroTikService;

@RestController
@RequestMapping("/api/mikrotik")
public class MikroTikController {

    @Autowired
    private MikroTikService mikroTikService;

    @GetMapping("/users")
    @PreAuthorize("hasAnyAuthority('ROLE_SUPER_ADMIN', 'ROLE_ADMIN')")
    public ResponseEntity<List<?>> getActiveUsers() {
        List<?> users = mikroTikService.getActiveHotspotUsers();
        return ResponseEntity.ok(users);
    }
}
