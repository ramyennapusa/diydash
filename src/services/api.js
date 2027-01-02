// API Client for Draft2Done. Auth is Cognito-only; set VITE_API_BASE_URL and VITE_COGNITO_* in .env.

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

import { documentContentType } from './documentTypes';

const STORAGE_KEY = 'draft2done_user';

async function getIdToken() {
  try {
    const { auth } = await import('./auth');
    return auth.getIdToken();
  } catch {
    return null;
  }
}

class Draft2DoneAPI {
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl;
    this.userEmail = null;
    this.onUnauthorized = null;
  }

  setUser(user) {
    this.userEmail = user && user.email ? String(user.email).trim().toLowerCase() : null;
  }

  setOnUnauthorized(callback) {
    this.onUnauthorized = callback;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...options.headers };
    if (method !== 'GET') {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    }
    const idToken = await getIdToken();
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }
    if (this.userEmail && !options.skipUserEmail) {
      headers['X-User-Email'] = this.userEmail;
    }
    const config = {
      headers,
      ...options,
    };

    try {
      const response = await fetch(url, config);
      let data;
      try {
        data = await response.json();
      } catch (_) {
        data = { message: response.statusText || 'Invalid response' };
      }

      if (!response.ok) {
        if (response.status === 401) {
          try {
            localStorage.removeItem(STORAGE_KEY);
            const msg = (data && data.message) ? data.message : 'Please sign in again.';
            sessionStorage.setItem('loginMessage', msg);
          } catch (_) {}
          this.onUnauthorized?.();
        }
        let errorMessage = data.message || data.error || `API request failed with status ${response.status}`;
        // Free plan limit: upgrading is only possible in the iPhone app for now.
        if (response.status === 402 && data && data.code === 'PRO_REQUIRED' && !data.ownerMustUpgrade) {
          errorMessage = `${errorMessage} You can upgrade in the Draft2Done iPhone app.`;
        }
        const error = new Error(errorMessage);
        error.status = response.status;
        error.data = data;
        throw error;
      }

      return data;
    } catch (error) {
      console.error('API Error:', error);
      if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
        throw new Error(
          'Cannot reach the server. Check that the API is deployed, the URL in src/services/api.js is correct, and CORS is enabled.'
        );
      }
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(error.message || 'API request failed');
    }
  }

  // Get all projects (summary view by default — smaller payload for list screens)
  async getProjects(status = null, { view = 'summary' } = {}) {
    const params = new URLSearchParams();
    if (this.userEmail) params.set('owner', this.userEmail);
    if (status && status !== 'All') params.set('status', status);
    if (view) params.set('view', view);
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request(`/projects${query}`, { skipUserEmail: true });
  }

  // Get single project by ID
  async getProject(id) {
    return this.request(`/projects/${id}`);
  }

  // Create new project with optional image upload to S3
  async createProject(projectData) {
    // Prepare the request body
    const requestBody = {
      title: projectData.title,
      description: projectData.description || '',
      status: projectData.status || 'Planning',
      difficulty: projectData.difficulty || 'Beginner',
      estimatedTime: projectData.estimatedTime || '',
      pictures: [],
      tasks: [],
      videos: [],
      materials: [],
      references: []
    };

    // If imageData is provided (base64), include it for S3 upload
    if (projectData.imageData) {
      requestBody.imageData = projectData.imageData;
      requestBody.imageContentType = projectData.imageContentType || 'image/jpeg';
    } else if (projectData.image && projectData.image.trim()) {
      // If it's a URL string, send it as is
      requestBody.image = projectData.image.trim();
    }

    return this.request('/projects', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
  }

  // Update existing project
  async updateProject(id, projectData) {
    return this.request(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(projectData),
    });
  }

  // Documents: private files. Upload goes straight to storage with a short-lived link.
  // kind: 'receipt' for budget receipts (images / PDF, hidden from the Documents tab).
  async uploadDocument(projectId, file, { kind } = {}) {
    const contentType = documentContentType(file.name) || file.type;
    const extra = kind ? { kind } : {};
    const ticket = await this.request(`/projects/${projectId}/documents`, {
      method: 'POST',
      body: JSON.stringify({ action: 'upload-url', name: file.name, contentType, size: file.size, ...extra }),
    });
    const put = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      headers: ticket.headers || { 'Content-Type': contentType },
      body: file,
    });
    if (!put.ok) throw new Error('Upload failed. Please try again.');
    const res = await this.request(`/projects/${projectId}/documents`, {
      method: 'POST',
      body: JSON.stringify({ action: 'confirm', documentId: ticket.documentId, name: file.name, contentType, ...extra }),
    });
    return res.document;
  }

  async getDocumentUrl(projectId, documentId, { download = false } = {}) {
    const res = await this.request(
      `/projects/${projectId}/documents/${encodeURIComponent(documentId)}${download ? '?download=1' : ''}`
    );
    return res.url;
  }

  async deleteDocument(projectId, documentId) {
    const res = await this.request(`/projects/${projectId}/documents/${encodeURIComponent(documentId)}`, {
      method: 'DELETE',
    });
    return res.documents || [];
  }

  // Delete project
  async deleteProject(id) {
    return this.request(`/projects/${id}`, {
      method: 'DELETE',
    });
  }

  // Delete current user account (Cognito + backend data). Clears session on success.
  async deleteAccount() {
    const result = await this.request('/auth/account', { method: 'DELETE' });
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    return result;
  }

  // Draft2Done Pro: plan (free / pro), free limits and this account's usage. Purchases happen in the iPhone app.
  async getSubscription() {
    const res = await this.request('/subscription')
    return res?.subscription || null
  }

  // Admin dashboard data (Cognito group "admin" only). refreshCosts asks AWS for costs again ($0.02).
  async getAdminStats({ refreshCosts = false } = {}) {
    return this.request(`/admin/stats${refreshCosts ? '?refreshCosts=1' : ''}`)
  }

  // Page title for a link, so the Links form can fill it in. Returns '' when the page can't be read.
  async getLinkPreview(url) {
    const res = await this.request(`/link-preview?url=${encodeURIComponent(url)}`)
    return (res && typeof res.title === 'string') ? res.title : ''
  }

  // Current user's profile (name, country, profile photo). Shared with the iPhone app.
  async getProfile() {
    const res = await this.request('/auth/account')
    return res?.profile || null
  }

  // Update profile. Pass avatarData (base64 or data URL) to replace the photo, or removeAvatar: true to clear it.
  async updateProfile({ name, country, avatarData, avatarContentType, removeAvatar } = {}) {
    const body = {}
    if (name !== undefined) body.name = name
    if (country !== undefined) body.country = country
    if (avatarData) {
      body.avatarData = avatarData
      body.avatarContentType = avatarContentType || 'image/jpeg'
    } else if (removeAvatar) {
      body.removeAvatar = true
    }
    const res = await this.request('/auth/account', { method: 'PUT', body: JSON.stringify(body) })
    return res?.profile || null
  }

  // Pin / unpin a project at the top of the signed-in user's own list (personal, not shared).
  async setProjectPin(projectId, pinned) {
    const res = await this.request('/auth/account', {
      method: 'PUT',
      body: JSON.stringify({ pinProjectId: projectId, pinned: !!pinned })
    })
    return res?.pinnedProjectIds || []
  }

  // Update project status
  async updateProjectStatus(id, status) {
    return this.updateProject(id, { status });
  }

  // Add task to project (uses dedicated endpoint)
  async addTask(projectId, task) {
    return this.request(`/projects/${projectId}/tasks`, {
      method: 'POST',
      body: JSON.stringify({
        title: task.title,
        description: task.description || '',
        completed: task.completed !== undefined ? task.completed : false,
        estimatedTime: task.estimatedTime || '',
        difficulty: task.difficulty || 'Beginner',
        order: task.order,
        category: task.category || 'Planning',
        id: task.id
      }),
    });
  }

  // Get tasks for a project
  async getTasks(projectId) {
    return this.request(`/projects/${projectId}/tasks`);
  }

  // Generate AI task title suggestions for a project
  async generateTasks(title, description) {
    return this.request('/ai/generate-tasks', {
      method: 'POST',
      body: JSON.stringify({ title, description }),
    });
  }

  // Identify purchasable products in an image (Claude only, fast)
  async identifyProducts(s3Key, imageUrl) {
    const payload = {};
    if (s3Key) payload.s3Key = s3Key;
    else if (imageUrl) payload.imageUrl = imageUrl;
    return this.request('/ai/suggest-products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Fetch shopping listings for a specific product by search query (SerpAPI)
  async fetchProductListings(searchQuery) {
    return this.request('/ai/suggest-products', {
      method: 'POST',
      body: JSON.stringify({ searchQuery }),
    });
  }

  // Identify the product at a click point (Claude only, no SerpAPI — fast first phase).
  // When imageData (base64 JPEG crop) is provided, Lambda uses it directly instead of
  // fetching the full image — much more reliable than coordinate-based identification.
  async identifyAtPoint(s3Key, imageUrl, clickX, clickY, imageData) {
    const payload = { clickX, clickY, identifyOnly: true };
    if (imageData) {
      payload.imageData = imageData;
    } else if (s3Key) {
      payload.s3Key = s3Key;
    } else if (imageUrl) {
      payload.imageUrl = imageUrl;
    }
    return this.request('/ai/suggest-products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Identify the product at a click point and fetch shopping listings in one call
  async identifyAndShopAtPoint(s3Key, imageUrl, clickX, clickY) {
    const payload = { clickX, clickY };
    if (s3Key) payload.s3Key = s3Key;
    else if (imageUrl) payload.imageUrl = imageUrl;
    return this.request('/ai/suggest-products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Update task completion
  async toggleTask(projectId, taskId) {
    const project = await this.getProject(projectId);
    const tasks = project.tasks.map(task =>
      task.id === taskId ? { ...task, completed: !task.completed } : task
    );
    return this.updateProject(projectId, { tasks });
  }

  // Add picture to project (uploads to S3)
  async addPicture(projectId, picture) {
    // Use dedicated upload endpoint if imageData is provided
    if (picture.imageData) {
      return this.request(`/projects/${projectId}/pictures`, {
        method: 'POST',
        body: JSON.stringify({
          imageData: picture.imageData,
          imageContentType: picture.imageContentType || 'image/jpeg',
          caption: picture.caption || '',
          type: picture.type || 'progress',
          id: picture.id,
          order: picture.order
        }),
      });
    } else {
      // Fallback to update project if no imageData (for URL-based pictures)
      const project = await this.getProject(projectId);
      const pictures = [...(project.pictures || []), picture];
      return this.updateProject(projectId, { pictures });
    }
  }

  // Add video to project (uploads to S3 or adds URL)
  async addVideo(projectId, video) {
    // Use dedicated upload endpoint if videoData is provided or url is provided
    if (video.videoData || video.url) {
      return this.request(`/projects/${projectId}/videos`, {
        method: 'POST',
        body: JSON.stringify({
          videoData: video.videoData,
          videoContentType: video.videoContentType,
          url: video.url,
          title: video.title || 'Untitled Video',
          description: video.description || '',
          type: video.type || 'tutorial',
          duration: video.duration || '0:00',
          thumbnail: video.thumbnail || '',
          id: video.id
        }),
      });
    } else {
      // Fallback to update project if no videoData or url
      const project = await this.getProject(projectId);
      const videos = [...(project.videos || []), video];
      return this.updateProject(projectId, { videos });
    }
  }

  // Add material to project
  async addMaterial(projectId, material) {
    const project = await this.getProject(projectId);
    const materials = [...(project.materials || []), material];
    return this.updateProject(projectId, { materials });
  }

  // Toggle material purchased status
  async toggleMaterialPurchased(projectId, materialId) {
    const project = await this.getProject(projectId);
    const materials = project.materials.map(material =>
      material.id === materialId ? { ...material, purchased: !material.purchased } : material
    );
    return this.updateProject(projectId, { materials });
  }

  // Add reference to project
  async addReference(projectId, reference) {
    const project = await this.getProject(projectId);
    const references = [...(project.references || []), reference];
    return this.updateProject(projectId, { references });
  }

  // Delete picture from project
  async deletePicture(projectId, pictureId) {
    const project = await this.getProject(projectId);
    // likedBy and markup are filled in by the server; don't write copies of them back.
    const pictures = (project.pictures || [])
      .filter(pic => pic.id !== pictureId)
      .map(({ likedBy, markup, ...rest }) => rest); // eslint-disable-line no-unused-vars
    return this.updateProject(projectId, { pictures });
  }

  // Like / unlike a picture. Returns { pictureId, likedBy: [emails] }.
  async setPictureLike(projectId, pictureId, liked) {
    return this.request(`/projects/${projectId}/pictures/${encodeURIComponent(pictureId)}/like`, {
      method: 'POST',
      body: JSON.stringify({ liked: !!liked }),
    });
  }

  // Replace a picture's markup layer (empty list removes it). Returns { pictureId, markup: [...] }.
  async savePictureMarkup(projectId, pictureId, items) {
    return this.request(`/projects/${projectId}/pictures/${encodeURIComponent(pictureId)}/markup`, {
      method: 'PUT',
      body: JSON.stringify({ items }),
    });
  }

  // Collaborators: list, add, remove (permission: 'view' | 'edit')
  async getCollaborators(projectId) {
    return this.request(`/projects/${projectId}/collaborators`);
  }

  async addCollaborator(projectId, { email, permission }) {
    return this.request(`/projects/${projectId}/collaborators`, {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), permission: permission === 'edit' ? 'edit' : 'view' }),
    });
  }

  async removeCollaborator(projectId, email) {
    const normalized = String(email || '').trim().toLowerCase();
    const encoded = encodeURIComponent(normalized);
    return this.request(`/projects/${projectId}/collaborators/${encoded}`, { method: 'DELETE' });
  }

  // Redeem invite token (after signup/login). Returns { projectId }.
  async redeemInvite(token) {
    return this.request('/invite/redeem', {
      method: 'POST',
      body: JSON.stringify({ token: String(token).trim() }),
    });
  }

  // Collaboration requests (pending invite to a project – accept or decline)
  async acceptCollaborationRequest(projectId) {
    return this.request('/collaboration-requests/accept', {
      method: 'POST',
      body: JSON.stringify({ projectId: String(projectId).trim() }),
    });
  }

  async declineCollaborationRequest(projectId) {
    return this.request('/collaboration-requests/decline', {
      method: 'POST',
      body: JSON.stringify({ projectId: String(projectId).trim() }),
    });
  }
}

// Export singleton instance
const apiClient = new Draft2DoneAPI();
export default apiClient;

