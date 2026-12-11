import os
from dataclasses import dataclass

@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv('DATABASE_URL', 'sqlite:///./arithmo.db')
    secret_key: str = os.getenv('SECRET_KEY', '')
    production: bool = os.getenv('RENDER', '').lower() == 'true' or os.getenv('APP_ENV') == 'production'
    resend_api_key: str = os.getenv('RESEND_API_KEY', '')
    email_from: str = os.getenv('EMAIL_FROM', '')
    public_url: str = (os.getenv('PUBLIC_URL') or os.getenv('RENDER_EXTERNAL_URL') or 'http://localhost:8000').rstrip('/')

    @property
    def email_configured(self):
        return bool(self.resend_api_key and self.email_from)
