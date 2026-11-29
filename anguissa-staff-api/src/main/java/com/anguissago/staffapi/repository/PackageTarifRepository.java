package com.anguissago.staffapi.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.anguissago.staffapi.models.PackageTarifEntity;

public interface PackageTarifRepository extends JpaRepository<PackageTarifEntity, Long> {

    Optional<PackageTarifEntity> findByProfilOffreIgnoreCase(String profilOffre);

    List<PackageTarifEntity> findAllByOrderByIdAsc();
}