package com.anguissago.staffapi.repository;

import com.anguissago.staffapi.models.RoleEntity;
import com.anguissago.staffapi.models.ERole; // Selon la façon dont vous nommez vos rôles (enum ou entité)
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface RoleRepository extends JpaRepository<RoleEntity, Long> {
    // Permet de retrouver un rôle par son nom (ex: "ROLE_ADMIN" ou "ROLE_SUPER_ADMIN")
    Optional<RoleEntity> findByName(ERole name);
}