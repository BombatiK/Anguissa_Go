package com.anguissago.staffapi.models;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;

@Entity
@Table(name = "PRESTATAIRES")
public class PrestataireEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "prestataire_seq")
    @SequenceGenerator(name = "prestataire_seq", sequenceName = "PRESTATAIRES_SEQ", allocationSize = 1)
    private Long id;

    @Column(name = "NOM", nullable = false, unique = true, length = 120)
    private String nom;

    @Column(name = "TELEPHONE", length = 40)
    private String telephone;

    @Column(name = "POURCENTAGE_COMMISSION", nullable = false, precision = 5, scale = 2)
    private BigDecimal pourcentageCommission;

    @Column(name = "ACTIF", nullable = false)
    private Boolean actif = true;

    @Column(name = "DATE_CREATION")
    private LocalDateTime dateCreation;

    @PrePersist
    protected void onCreate() {
        if (this.dateCreation == null) {
            this.dateCreation = LocalDateTime.now();
        }
        if (this.actif == null) {
            this.actif = true;
        }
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

    public String getTelephone() {
        return telephone;
    }

    public void setTelephone(String telephone) {
        this.telephone = telephone;
    }

    public BigDecimal getPourcentageCommission() {
        return pourcentageCommission;
    }

    public void setPourcentageCommission(BigDecimal pourcentageCommission) {
        this.pourcentageCommission = pourcentageCommission;
    }

    public Boolean getActif() {
        return actif;
    }

    public void setActif(Boolean actif) {
        this.actif = actif;
    }

    public LocalDateTime getDateCreation() {
        return dateCreation;
    }

    public void setDateCreation(LocalDateTime dateCreation) {
        this.dateCreation = dateCreation;
    }
}