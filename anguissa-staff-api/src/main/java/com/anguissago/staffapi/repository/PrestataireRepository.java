package com.anguissago.staffapi.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.anguissago.staffapi.models.PrestataireEntity;

public interface PrestataireRepository extends JpaRepository<PrestataireEntity, Long> {

    Optional<PrestataireEntity> findByNomIgnoreCase(String nom);

    List<PrestataireEntity> findAllByOrderByNomAsc();
}