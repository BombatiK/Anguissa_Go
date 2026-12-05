package com.anguissago.staffapi.controller;

import com.anguissago.staffapi.models.UserEntity;
import com.anguissago.staffapi.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/staff")
@CrossOrigin(origins = "*", maxAge = 3600)
public class StaffController {

    private final UserRepository userRepository;

    public StaffController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    // 1. Récupérer la liste de tout le staff (Accessible aux rôles ADMIN ou SUPER_ADMIN)
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    public ResponseEntity<List<UserEntity>> getAllStaff() {
        List<UserEntity> staffList = userRepository.findAll();
        // Astuce : En production, veillez à renvoyer un DTO allégé 
        // pour ne jamais exposer les mots de passe hachés (hash BCrypt).
        return ResponseEntity.ok(staffList);
    }

    // 2. Récupérer un membre spécifique par son ID
    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    public ResponseEntity<UserEntity> getStaffById(@PathVariable Long id) {
        return userRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // 3. Supprimer un membre du staff (Réservé exclusivement aux ADMINS)
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteStaff(@PathVariable Long id) {
        if (!userRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        userRepository.deleteById(id);
        return ResponseEntity.ok().body("Membre du staff supprimé avec succès.");
    }
}