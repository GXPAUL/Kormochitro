package com.kormochitro.dto;

import java.util.ArrayList;
import java.util.List;

public class DistributionPreviewRequest {
    private List<String> memberIds = new ArrayList<>();

    public List<String> getMemberIds() { return memberIds; }
    public void setMemberIds(List<String> memberIds) { this.memberIds = memberIds; }
}
