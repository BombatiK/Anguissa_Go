package com.anguissago.staffapi.models;

import java.time.OffsetDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "clients_prospectes")
public class ClientProspecteEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String nom;

    @Column(nullable = false, length = 120)
    private String prenom;

    @Column(nullable = false, length = 40)
    private String telephone;

    @Column(length = 160)
    private String email;

    @Column(name = "cree_par", length = 30)
    private String creePar;

    @Column(name = "position_gps", length = 100)
    private String positionGps;

    @Enumerated(EnumType.STRING)
    @Column(name = "statut_prospection", nullable = false, length = 30)
    private EStatutProspection statutProspection = EStatutProspection.NOUVEAU;

    @Column(length = 500)
    private String commentaire;

    @Column(name = "date_prospection", nullable = false, updatable = false)
    private OffsetDateTime dateProspection;

    @Column(name = "date_mise_a_jour", nullable = false)
    private OffsetDateTime dateMiseAJour;

    @PrePersist
    protected void onCreate() {
        normaliserChamps();
        OffsetDateTime now = OffsetDateTime.now();
        if (this.dateProspection == null) {
            this.dateProspection = now;
        }
        if (this.dateMiseAJour == null) {
            this.dateMiseAJour = now;
        }
        if (this.statutProspection == null) {
            this.statutProspection = EStatutProspection.NOUVEAU;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        normaliserChamps();
        this.dateMiseAJour = OffsetDateTime.now();
        if (this.statutProspection == null) {
            this.statutProspection = EStatutProspection.NOUVEAU;
        }
    }

    private void normaliserChamps() {
        this.nom = clean(this.nom);
        this.prenom = clean(this.prenom);
        this.telephone = clean(this.telephone);
        this.email = clean(this.email);
        this.creePar = clean(this.creePar);
        this.positionGps = clean(this.positionGps);
        this.commentaire = clean(this.commentaire);
    }

    private String clean(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getNom() {
        return nom;
    }

    public void setNom(String nom) {
        this.nom = nom;
    }

    public String getPrenom() {
        return prenom;
    }

    public void setPrenom(String prenom) {
        this.prenom = prenom;
    }

    public String getTelephone() {
        return telephone;
    }

    public void setTelephone(String telephone) {
        this.telephone = telephone;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getCreePar() {
        return creePar;
    }

    public void setCreePar(String creePar) {
        this.creePar = creePar;
    }

    public String getCreatedBy() {
        return creePar;
    }

    public String getGroupe() {
        return creePar;
    }

    public String getPositionGps() {
        return positionGps;
    }

    public void setPositionGps(String positionGps) {
        this.positionGps = positionGps;
    }

    public EStatutProspection getStatutProspection() {
        return statutProspection;
    }

    public void setStatutProspection(EStatutProspection statutProspection) {
        this.statutProspection = statutProspection;
    }

    public String getCommentaire() {
        return commentaire;
    }

    public void setCommentaire(String commentaire) {
        this.commentaire = commentaire;
    }

    public OffsetDateTime getDateProspection() {
        return dateProspection;
    }

    public void setDateProspection(OffsetDateTime dateProspection) {
        this.dateProspection = dateProspection;
    }

    public OffsetDateTime getDateMiseAJour() {
        return dateMiseAJour;
    }

    public void setDateMiseAJour(OffsetDateTime dateMiseAJour) {
        this.dateMiseAJour = dateMiseAJour;
    }
}