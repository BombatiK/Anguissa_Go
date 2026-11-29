package com.anguissago.staffapi.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.anguissago.staffapi.models.TransitPartenaireEntity;

public interface TransitPartenaireRepository extends JpaRepository<TransitPartenaireEntity, Long> {

    List<TransitPartenaireEntity> findByMoisComptableOrderByDateOperationDescIdDesc(String moisComptable);

    List<TransitPartenaireEntity> findByMoisComptableAndPrestataireIdOrderByDateOperationDescIdDesc(
            String moisComptable,
            Long prestataireId
    );
}