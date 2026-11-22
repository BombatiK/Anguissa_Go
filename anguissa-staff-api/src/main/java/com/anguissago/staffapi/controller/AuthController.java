package com.anguissago.staffapi.controller;

import lombok.Data;

import java.util.HashSet;
import java.util.Set;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import com.anguissago.staffapi.models.ERole;
import com.anguissago.staffapi.models.JwtResponse;
import com.anguissago.staffapi.models.RoleEntity;
import com.anguissago.staffapi.models.UserEntity;
import com.anguissago.staffapi.repository.RoleRepository;
import com.anguissago.staffapi.repository.UserRepository;
import com.anguissago.staffapi.security.JwtUtils;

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
    @Transactional
    public ResponseEntity<?> authenticateUser(@Valid @RequestBody LoginRequest loginRequest) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(loginRequest.getUsername(), loginRequest.getPassword()));

        SecurityContextHolder.getContext().setAuthentication(authentication);
        UserDetails userDetails = (UserDetails) authentication.getPrincipal();
        String jwt = jwtUtils.generateJwtToken(userDetails);

        UserEntity userEntity = userRepository.findByUsername(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("Erreur : Utilisateur introuvable en base Oracle."));

        return ResponseEntity.ok(new JwtResponse(
                jwt,
                userEntity.getId(),
                userEntity.getUsername(),
                userEntity.getEmail(),
                userEntity.getRoles()));
    }

    @PostMapping("/register")
    public ResponseEntity<?> registerUser(@Valid @RequestBody SignupRequest signupRequest) {
        // 1. Vérifier si le nom d'utilisateur existe déjà
        if (userRepository.existsByUsername(signupRequest.getUsername())) {
            return ResponseEntity.badRequest().body("Erreur : Ce nom d'utilisateur est déjà pris !");
        }

        // 2. Créer le nouvel utilisateur et hacher son mot de passe avec BCrypt
        UserEntity user = new UserEntity();
        user.setUsername(signupRequest.getUsername());
        user.setEmail(signupRequest.getEmail());
        user.setPassword(encoder.encode(signupRequest.getPassword())); // <-- HACHAGE BCRYPT AUTOMATIQUE

        // 3. Gestion des rôles (Exemple simplifié)
        Set<String> strRoles = signupRequest.getRoles();
        Set<RoleEntity> roles = new HashSet<>();

        if (strRoles == null) {
            // Rôle par défaut si aucun n'est spécifié
            RoleEntity userRole = roleRepository.findByName(ERole.ROLE_MODERATOR)
                    .orElseThrow(() -> new RuntimeException("Erreur: Rôle introuvable."));
            roles.add(userRole);
        } else {
            strRoles.forEach(role -> {
                switch (role) {
                    case "admin":
                        RoleEntity adminRole = roleRepository.findByName(ERole.ROLE_ADMIN)
                                .orElseThrow(() -> new RuntimeException("Erreur: Rôle introuvable."));
                        roles.add(adminRole);
                        break;
                    default:
                        RoleEntity defaultRole = roleRepository.findByName(ERole.ROLE_MODERATOR)
                                .orElseThrow(() -> new RuntimeException("Erreur: Rôle introuvable."));
                        roles.add(defaultRole);
                }
            });
        }
        user.setRoles(roles);

        // 4. Sauvegarde en base de données
        userRepository.save(user);

        return ResponseEntity.ok("Utilisateur enregistré avec succès !");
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
    private Set<String> roles;
}