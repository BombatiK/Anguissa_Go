package com.anguissago.staffapi.models;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;

@Entity
@Table(name = "PACKAGE_TARIFS")
public class PackageTarifEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "package_tarif_seq")
    @SequenceGenerator(name = "package_tarif_seq", sequenceName = "PACKAGE_TARIF_SEQ", allocationSize = 1)
    private Long id;

    @Column(name = "PROFIL_OFFRE", nullable = false, unique = true, length = 60)
    private String profilOffre;

    @Column(name = "MONTANT_FCFA", nullable = false, precision = 12, scale = 2)
    private BigDecimal montantFcfa;

    @Column(name = "DATE_MISE_A_JOUR")
    private LocalDateTime dateMiseAJour;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        this.dateMiseAJour = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getProfilOffre() {
        return profilOffre;
    }

    public void setProfilOffre(String profilOffre) {
        this.profilOffre = profilOffre;
    }

    public BigDecimal getMontantFcfa() {
        return montantFcfa;
    }

    public void setMontantFcfa(BigDecimal montantFcfa) {
        this.montantFcfa = montantFcfa;
    }

    public LocalDateTime getDateMiseAJour() {
        return dateMiseAJour;
    }

    public void setDateMiseAJour(LocalDateTime dateMiseAJour) {
        this.dateMiseAJour = dateMiseAJour;
    }
}