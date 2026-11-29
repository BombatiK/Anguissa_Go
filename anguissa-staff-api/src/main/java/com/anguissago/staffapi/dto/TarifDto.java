package com.anguissago.staffapi.dto;

import java.math.BigDecimal;

public class TarifDto {
    private Long id;
    private String profilOffre;
    private BigDecimal montantFcfa;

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
}
