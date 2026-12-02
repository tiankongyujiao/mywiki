import request from './request'

export interface UploadResult {
  // 后端返回的公共地址，形如 /api/uploads/2026/12/uuid.png
  url: string
}

export const fileApi = {
  upload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    // 不手动设置 Content-Type，交给浏览器带上 multipart boundary
    return request.post<unknown, UploadResult>('/uploads', form)
  },
}
