package com.kormochitro.model;

import java.util.List;

public class DistributionPlan {
    private String templateKey;
    private int teamSize;
    private List<ParentTask> parentTasks;
    private boolean previewOnly;

    public DistributionPlan(String templateKey, int teamSize, List<ParentTask> parentTasks) {
        this.templateKey = templateKey;
        this.teamSize = teamSize;
        this.parentTasks = parentTasks;
        this.previewOnly = true;
    }

    public String getTemplateKey() { return templateKey; }
    public int getTeamSize() { return teamSize; }
    public List<ParentTask> getParentTasks() { return parentTasks; }
    public boolean isPreviewOnly() { return previewOnly; }
}
