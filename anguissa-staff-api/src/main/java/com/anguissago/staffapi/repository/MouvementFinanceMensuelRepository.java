package com.anguissago.staffapi.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.anguissago.staffapi.models.MouvementFinanceMensuelEntity;

public interface MouvementFinanceMensuelRepository extends JpaRepository<MouvementFinanceMensuelEntity, Long> {

    List<MouvementFinanceMensuelEntity> findByMoisComptableOrderByDateOperationDesc(String moisComptable);

    List<MouvementFinanceMensuelEntity> findByMoisComptableAndPrestataireIdOrderByDateOperationDesc(
            String moisComptable,
            Long prestataireId
    );
}