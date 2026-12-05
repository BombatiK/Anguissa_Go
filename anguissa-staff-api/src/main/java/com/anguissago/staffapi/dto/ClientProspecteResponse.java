package com.anguissago.staffapi.dto;

import java.time.OffsetDateTime;

import com.anguissago.staffapi.models.ClientProspecteEntity;
import com.anguissago.staffapi.models.EStatutProspection;

public record ClientProspecteResponse(
        Long id,
        String nom,
        String prenom,
        String telephone,
        String email,
        String macAdresse,
        String positionGps,
        EStatutProspection statutProspection,
        String commentaire,
        OffsetDateTime dateProspection,
        OffsetDateTime dateMiseAJour) {
    public static ClientProspecteResponse fromEntity(ClientProspecteEntity entity) {
        return new ClientProspecteResponse(
                entity.getId(),
                entity.getNom(),
                entity.getPrenom(),
                entity.getTelephone(),
                entity.getEmail(),
                entity.getMacAdresse(),
                entity.getPositionGps(),
                entity.getStatutProspection(),
                entity.getCommentaire(),
                entity.getDateProspection(),
                entity.getDateMiseAJour());
    }
}
