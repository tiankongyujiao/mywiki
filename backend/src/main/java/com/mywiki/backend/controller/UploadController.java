package com.mywiki.backend.controller;

import com.mywiki.backend.common.Result;
import com.mywiki.backend.service.UploadService;
import com.mywiki.backend.vo.UploadVO;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/uploads")
public class UploadController {

    private final UploadService uploadService;

    public UploadController(UploadService uploadService) {
        this.uploadService = uploadService;
    }

    @PostMapping
    public Result<UploadVO> upload(@RequestParam("file") MultipartFile file) {
        return Result.success(uploadService.store(file));
    }
}
