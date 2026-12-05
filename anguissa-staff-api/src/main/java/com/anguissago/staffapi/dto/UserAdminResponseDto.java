package com.anguissago.staffapi.dto;

import java.util.List;

public record UserAdminResponseDto(Long id,
        String username,
        String email,
        List<String> roles) {

}
