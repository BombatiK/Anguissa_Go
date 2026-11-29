package com.anguissago.staffapi.repository;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.anguissago.staffapi.models.AbonnementEntity;

@Repository
public interface AbonnementRepository extends JpaRepository<AbonnementEntity, Long> {

    List<AbonnementEntity> findByClient_IdOrderByDateCreationDesc(Long clientId);

    @Query("""
            SELECT a FROM AbonnementEntity a
            WHERE a.activation IS NOT NULL
              AND (a.expiration IS NULL OR a.expiration > :now)
            ORDER BY a.expiration ASC
            """)
    List<AbonnementEntity> findAbonnementsActifs(@Param("now") LocalDateTime now);

    List<AbonnementEntity> findByClientIdOrderByIdDesc(Long clientId);
}