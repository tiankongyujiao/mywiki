package com.mywiki.backend.vo;

import lombok.Data;

@Data
public class UploadVO {
    // 浏览器可直接访问的公共地址（带 /api 代理前缀）
    private String url;

    public UploadVO(String url) {
        this.url = url;
    }
}
