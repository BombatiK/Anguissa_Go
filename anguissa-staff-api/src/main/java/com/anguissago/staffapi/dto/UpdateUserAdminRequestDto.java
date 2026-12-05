package com.anguissago.staffapi.dto;

import java.util.List;

public record UpdateUserAdminRequestDto(String username,
        String email,
        String password,
        List<String> roles) {

}
