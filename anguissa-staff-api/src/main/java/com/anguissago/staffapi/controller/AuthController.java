package com.anguissago.staffapi.controller;

import java.util.HashSet;
import java.util.Set;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.models.ERole;
import com.anguissago.staffapi.models.JwtResponse;
import com.anguissago.staffapi.models.RoleEntity;
import com.anguissago.staffapi.models.UserEntity;
import com.anguissago.staffapi.repository.RoleRepository;
import com.anguissago.staffapi.repository.UserRepository;
import com.anguissago.staffapi.security.JwtUtils;

import jakarta.validation.Valid;
import lombok.Data;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*", maxAge = 3600)
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder encoder;
    private final JwtUtils jwtUtils;

    public AuthController(AuthenticationManager authenticationManager, UserRepository userRepository,
            RoleRepository roleRepository, PasswordEncoder encoder, JwtUtils jwtUtils) {
        this.authenticationManager = authenticationManager;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.encoder = encoder;
        this.jwtUtils = jwtUtils;
    }

    @PostMapping("/login")
    @Transactional(readOnly = true)
    public ResponseEntity<?> authenticateUser(@Valid @RequestBody LoginRequest loginRequest) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(loginRequest.getUsername(), loginRequest.getPassword()));

        SecurityContextHolder.getContext().setAuthentication(authentication);
        UserDetails userDetails = (UserDetails) authentication.getPrincipal();
        String jwt = jwtUtils.generateJwtToken(userDetails);

        UserEntity userEntity = userRepository.findByUsername(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("Erreur : Utilisateur introuvable en base."));

        return ResponseEntity.ok(new JwtResponse(
                jwt,
                userEntity.getId(),
                userEntity.getUsername(),
                userEntity.getEmail(),
                userEntity.getRoles()));
    }

    @PostMapping("/register")
    @Transactional
    public ResponseEntity<?> registerUser(@Valid @RequestBody SignupRequest signupRequest) {
        if (userRepository.existsByUsername(signupRequest.getUsername())) {
            return ResponseEntity.badRequest().body("Erreur : Ce nom d'utilisateur est déjà pris !");
        }

        if (signupRequest.getEmail() != null && !signupRequest.getEmail().isBlank()
                && userRepository.existsByEmail(signupRequest.getEmail().trim())) {
            return ResponseEntity.badRequest().body("Erreur : Cette adresse email est déjà utilisée !");
        }

        UserEntity user = new UserEntity();
        user.setUsername(signupRequest.getUsername().trim());
        user.setEmail(signupRequest.getEmail() != null ? signupRequest.getEmail().trim() : null);
        user.setPassword(encoder.encode(signupRequest.getPassword()));

        Set<String> requestedRoles = new HashSet<>();
        if (signupRequest.getRoles() != null && !signupRequest.getRoles().isEmpty()) {
            requestedRoles.addAll(signupRequest.getRoles());
        } else if (signupRequest.getRole() != null && !signupRequest.getRole().isBlank()) {
            requestedRoles.add(signupRequest.getRole().trim());
        }

        Set<RoleEntity> roles = new HashSet<>();
        boolean mayAssignRoles = hasAuthority("ROLE_ADMIN") || hasAuthority("ROLE_SUPER_ADMIN");
        if (requestedRoles.isEmpty() || !mayAssignRoles) {
            RoleEntity defaultRole = roleRepository.findByName(ERole.ROLE_USER)
                    .orElseThrow(() -> new RuntimeException("Erreur : Rôle par défaut introuvable."));
            roles.add(defaultRole);
        } else {
            for (String rawRole : requestedRoles) {
                if (rawRole == null || rawRole.isBlank()) {
                    continue;
                }
                ERole eRole = resolveERole(rawRole);
                if (eRole == ERole.ROLE_SUPER_ADMIN && !hasAuthority("ROLE_SUPER_ADMIN")) {
                    throw new AccessDeniedException("Seul un super administrateur peut attribuer ce rôle.");
                }
                RoleEntity roleEntity = roleRepository.findByName(eRole)
                        .orElseThrow(() -> new RuntimeException("Erreur : Rôle introuvable en base -> " + eRole.name()));
                roles.add(roleEntity);
            }
        }

        user.setRoles(roles);
        userRepository.save(user);

        return ResponseEntity.ok("Utilisateur enregistré avec succès !");
    }

    private boolean hasAuthority(String authority) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null
                && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .anyMatch(authority::equals);
    }

    private ERole resolveERole(String rawRole) {
        String normalized = rawRole.trim().toUpperCase();
        if (!normalized.startsWith("ROLE_")) {
            normalized = "ROLE_" + normalized;
        }
        return ERole.valueOf(normalized);
    }
}

@Data
class LoginRequest {
    private String username;
    private String password;
}

@Data
class SignupRequest {
    private String username;
    private String email;
    private String password;
    private String role;
    private Set<String> roles;
}