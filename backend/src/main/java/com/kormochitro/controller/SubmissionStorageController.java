package com.kormochitro.controller;

import com.kormochitro.exception.ApiException;
import com.kormochitro.service.SupabaseService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/submissions")
public class SubmissionStorageController {

    private final SupabaseService supabaseService;
    private final Map<String, String> fileTypes = new HashMap<>();

    public SubmissionStorageController(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;

        fileTypes.put("pdf", "application/pdf");
        fileTypes.put("doc", "application/msword");
        fileTypes.put("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        fileTypes.put("ppt", "application/vnd.ms-powerpoint");
        fileTypes.put("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
        fileTypes.put("odt", "application/vnd.oasis.opendocument.text");
        fileTypes.put("odp", "application/vnd.oasis.opendocument.presentation");
    }

    @PostMapping(path = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, String> upload(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam("assignmentId") UUID assignmentId,
            @RequestParam("teamId") UUID teamId,
            @RequestParam("taskId") UUID taskId,
            @RequestPart("file") MultipartFile file) {

        String token = supabaseService.checkUser(authorization);
        String userId = supabaseService.getAuthenticatedUserId(token);

        if (file == null || file.isEmpty() || file.getSize() > 20 * 1024 * 1024) {
            throw new ApiException(400, "Choose a file larger than 0 bytes and no larger than 20 MB.");
        }

        String fileName = file.getOriginalFilename();

        if (fileName == null) {
            throw new ApiException(400, "The file name is missing.");
        }

        fileName = fileName.replace("\\", "/");
        int slash = fileName.lastIndexOf("/");
        if (slash >= 0) {
            fileName = fileName.substring(slash + 1);
        }
        fileName = fileName.trim();

        int dot = fileName.lastIndexOf(".");
        if (dot < 1 || dot == fileName.length() - 1) {
            throw new ApiException(400, "Supported files: PDF, DOC/DOCX, PPT/PPTX, ODT and ODP.");
        }

        String extension = fileName.substring(dot + 1).toLowerCase();
        String mimeType = fileTypes.get(extension);

        if (mimeType == null) {
            throw new ApiException(400, "Supported files: PDF, DOC/DOCX, PPT/PPTX, ODT and ODP.");
        }

        String storagePath = assignmentId + "/" + teamId + "/" + taskId + "/"
                + userId + "/" + UUID.randomUUID() + "." + extension;

        try {
            supabaseService.uploadStorageFile(token, storagePath, file.getBytes(), mimeType);
        } catch (ApiException error) {
            throw error;
        } catch (Exception error) {
            throw new ApiException(502, "The evidence file could not be uploaded.");
        }

        Map<String, String> result = new HashMap<>();
        result.put("storagePath", storagePath);
        result.put("fileName", fileName);
        result.put("mimeType", mimeType);
        return result;
    }

    @DeleteMapping("/upload")
    public Map<String, String> remove(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> body) {
        String token = supabaseService.checkUser(authorization);
        String userId = supabaseService.getAuthenticatedUserId(token);

        if (body == null || body.get("storagePath") == null) {
            throw new ApiException(400, "The file path is missing.");
        }

        String storagePath = String.valueOf(body.get("storagePath"));
        String[] pathParts = storagePath.split("/");

        if (pathParts.length != 5 || !pathParts[3].equals(userId) || storagePath.contains("..")) {
            throw new ApiException(403, "You are not allowed to remove this file.");
        }

        supabaseService.removeStorageFile(token, storagePath);

        Map<String, String> result = new HashMap<>();
        result.put("status", "removed");
        return result;
    }
}
