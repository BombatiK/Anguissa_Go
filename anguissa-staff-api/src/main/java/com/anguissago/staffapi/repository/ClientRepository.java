package com.anguissago.staffapi.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.anguissago.staffapi.models.ClientEntity;

@Repository
public interface ClientRepository extends JpaRepository<ClientEntity, Long> {

    Optional<ClientEntity> findByTelephone(String telephone);

    Optional<ClientEntity> findByEmail(String email);

    List<ClientEntity> findByNomContainingIgnoreCaseOrPrenomContainingIgnoreCase(String nom, String prenom);

    @Query("SELECT DISTINCT c FROM ClientEntity c LEFT JOIN FETCH c.abonnements WHERE c.id = :id")
    Optional<ClientEntity> findByIdWithAbonnements(@Param("id") Long id);

    @Query("SELECT DISTINCT c FROM ClientEntity c LEFT JOIN FETCH c.abonnements ORDER BY c.id DESC")
    List<ClientEntity> findAllWithAbonnements();
}