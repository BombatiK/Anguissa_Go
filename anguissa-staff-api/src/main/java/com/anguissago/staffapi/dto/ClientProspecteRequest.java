package com.anguissago.staffapi.dto;

import com.anguissago.staffapi.models.EStatutProspection;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ClientProspecteRequest(
        @NotBlank(message = "Le nom est obligatoire")
        @Size(max = 120)
        String nom,

        @NotBlank(message = "Le prénom est obligatoire")
        @Size(max = 120)
        String prenom,

        @NotBlank(message = "Le téléphone est obligatoire")
        @Size(max = 40)
        String telephone,

        @Size(max = 160)
        String email,

        @Size(max = 30)
        String macAdresse,

        @Size(max = 100)
        String positionGps,

        EStatutProspection statutProspection,

        @Size(max = 500)
        String commentaire
) {}