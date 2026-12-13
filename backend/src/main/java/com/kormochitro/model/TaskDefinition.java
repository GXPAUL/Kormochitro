package com.kormochitro.model;

public class TaskDefinition {
    private String title;
    private String description;
    private String taskType;

    public TaskDefinition(String title, String description, String taskType) {
        this.title = title;
        this.description = description;
        this.taskType = taskType;
    }

    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getTaskType() { return taskType; }
}
