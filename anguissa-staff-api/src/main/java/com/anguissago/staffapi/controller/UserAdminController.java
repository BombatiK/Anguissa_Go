package com.anguissago.staffapi.controller;

import java.security.Principal;
import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import com.anguissago.staffapi.dto.UpdateUserAdminRequestDto;
import com.anguissago.staffapi.dto.UserAdminResponseDto;
import com.anguissago.staffapi.service.UserAdminService;

@RestController
@RequestMapping("/api/admin/users")
@PreAuthorize("hasAuthority('ROLE_SUPER_ADMIN')")
public class UserAdminController {

    private final UserAdminService userAdminService;

    public UserAdminController(UserAdminService userAdminService) {
        this.userAdminService = userAdminService;
    }

    @GetMapping
    public ResponseEntity<List<UserAdminResponseDto>> getAllUsers() {
        return ResponseEntity.ok(userAdminService.listerTous());
    }

    @PutMapping("/{id}")
    public ResponseEntity<UserAdminResponseDto> updateUser(
            @PathVariable Long id,
            @RequestBody UpdateUserAdminRequestDto request,
            Principal principal) {
        return ResponseEntity.ok(userAdminService.modifier(id, request, principal.getName()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteUser(@PathVariable Long id, Principal principal) {
        userAdminService.supprimer(id, principal.getName());
        return ResponseEntity.noContent().build();
    }
}