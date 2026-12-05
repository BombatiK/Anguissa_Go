package com.anguissago.staffapi.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.anguissago.staffapi.models.ClientProspecteEntity;
import com.anguissago.staffapi.models.EStatutProspection;

public interface ClientProspecteRepository extends JpaRepository<ClientProspecteEntity, Long> {

    List<ClientProspecteEntity> findAllByOrderByDateProspectionDescIdDesc();

    List<ClientProspecteEntity> findByStatutProspectionOrderByDateProspectionDescIdDesc(
            EStatutProspection statutProspection);

    @Query("""
            SELECT p FROM ClientProspecteEntity p
            WHERE (:statut IS NULL OR p.statutProspection = :statut)
              AND (
                :q IS NULL OR :q = '' OR
                LOWER(p.nom) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')) OR
                LOWER(p.prenom) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')) OR
                LOWER(p.telephone) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')) OR
                LOWER(COALESCE(p.email, '')) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')) OR
                LOWER(COALESCE(p.macAdresse, '')) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')) OR
                LOWER(COALESCE(p.positionGps, '')) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')) OR
                LOWER(COALESCE(p.commentaire, '')) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
              )
            ORDER BY p.dateProspection DESC, p.id DESC
            """)
    List<ClientProspecteEntity> rechercher(
            @Param("statut") EStatutProspection statut,
            @Param("q") String query);
}