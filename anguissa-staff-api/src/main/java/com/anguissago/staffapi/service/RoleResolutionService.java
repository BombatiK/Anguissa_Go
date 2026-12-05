package com.anguissago.staffapi.service;

import java.util.HashSet;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.anguissago.staffapi.models.ERole;
import com.anguissago.staffapi.models.RoleEntity; // adapte au nom exact de ton entité Role
import com.anguissago.staffapi.repository.RoleRepository; // adapte au nom exact de ton repository

@Service
public class RoleResolutionService {

    private final RoleRepository roleRepository;

    public RoleResolutionService(RoleRepository roleRepository) {
        this.roleRepository = roleRepository;
    }

    public Set<RoleEntity> resolveRolesForRegistration(String requestedRole) {
        String raw = (requestedRole == null || requestedRole.isBlank())
                ? "ROLE_USER"
                : requestedRole.trim().toUpperCase();

        if (!raw.startsWith("ROLE_")) {
            raw = "ROLE_" + raw;
        }

        ERole eRole;
        try {
            eRole = ERole.valueOf(raw);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu : " + requestedRole);
        }

        RoleEntity roleEntity = roleRepository.findByName(eRole)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Rôle non enregistré en base : " + eRole.name()
                ));

        Set<RoleEntity> roles = new HashSet<>();
        roles.add(roleEntity);
        return roles;
    }
}