import { AuthService } from "../auth/auth-core.js";

const authService = new AuthService();

if (authService.isAuthenticated()) {
  window.location.replace("./pages/dashboard.html");
} else {
  window.location.replace("./auth/login.html");
}
