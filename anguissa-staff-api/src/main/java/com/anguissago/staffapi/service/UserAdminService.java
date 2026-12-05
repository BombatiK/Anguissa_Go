package com.anguissago.staffapi.service;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.anguissago.staffapi.dto.UpdateUserAdminRequestDto;
import com.anguissago.staffapi.dto.UserAdminResponseDto;
import com.anguissago.staffapi.models.ERole;
import com.anguissago.staffapi.models.RoleEntity;
import com.anguissago.staffapi.models.UserEntity;
import com.anguissago.staffapi.repository.RoleRepository;
import com.anguissago.staffapi.repository.UserRepository;

@Service
@Transactional
public class UserAdminService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    public UserAdminService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public List<UserAdminResponseDto> listerTous() {
        return userRepository.findAll().stream()
                .map(this::toResponse)
                .toList();
    }

    public UserAdminResponseDto modifier(@NonNull Long id, UpdateUserAdminRequestDto req, String currentUsername) {
        UserEntity user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));

        if (req.username() != null && !req.username().isBlank()) {
            String newUsername = req.username().trim();
            if (!newUsername.equalsIgnoreCase(user.getUsername()) && userRepository.existsByUsername(newUsername)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce nom d'utilisateur est déjà utilisé.");
            }
            user.setUsername(newUsername);
        }

        if (req.email() != null && !req.email().isBlank()) {
            String newEmail = req.email().trim();
            if (!newEmail.equalsIgnoreCase(user.getEmail()) && userRepository.existsByEmail(newEmail)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette adresse email est déjà utilisée.");
            }
            user.setEmail(newEmail);
        }

        if (req.password() != null && !req.password().isBlank()) {
            if (req.password().trim().length() < 4) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Le mot de passe doit contenir au moins 4 caractères.");
            }
            user.setPassword(passwordEncoder.encode(req.password().trim()));
        }

        if (req.roles() != null && !req.roles().isEmpty()) {
            Set<RoleEntity> nouveauxRoles = new HashSet<>();
            for (String rawRole : req.roles()) {
                ERole eRole = parseERole(rawRole);
                RoleEntity roleEntity = roleRepository.findByName(eRole)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                                "Rôle introuvable : " + rawRole));
                nouveauxRoles.add(roleEntity);
            }

            // Sécurité : empêcher un SUPER_ADMIN de retirer son propre rôle SUPER_ADMIN
            if (user.getUsername().equalsIgnoreCase(currentUsername)
                    && nouveauxRoles.stream().noneMatch(r -> r.getName() == ERole.ROLE_SUPER_ADMIN)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Vous ne pouvez pas retirer votre propre rôle SUPER_ADMIN.");
            }

            user.setRoles(nouveauxRoles);
        }

        UserEntity saved = userRepository.save(Objects.requireNonNull(user));
        return toResponse(saved);
    }

    public void supprimer(@NonNull Long id, String currentUsername) {
        UserEntity user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));

        if (user.getUsername().equalsIgnoreCase(currentUsername)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Vous ne pouvez pas supprimer votre propre compte.");
        }

        userRepository.delete(user);
    }

    private ERole parseERole(String value) {
        String normalized = value.trim().toUpperCase();
        if (!normalized.startsWith("ROLE_")) {
            normalized = "ROLE_" + normalized;
        }
        try {
            return ERole.valueOf(normalized);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle invalide : " + value);
        }
    }

    private UserAdminResponseDto toResponse(UserEntity user) {
        List<String> roleNames = user.getRoles().stream()
                .map(r -> r.getName().name())
                .sorted()
                .toList();
        return new UserAdminResponseDto(user.getId(), user.getUsername(), user.getEmail(), roleNames);
    }
}