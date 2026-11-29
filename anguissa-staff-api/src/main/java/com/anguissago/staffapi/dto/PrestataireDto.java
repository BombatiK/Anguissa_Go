package com.anguissago.staffapi.dto;

import java.math.BigDecimal;

public class PrestataireDto {
    private Long id;
    private String nom;
    private String telephone;
    private BigDecimal pourcentageCommission;
    private Boolean actif = Boolean.TRUE;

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
}
