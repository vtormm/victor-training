// Solo claves PÚBLICAS (anon / publishable). NUNCA pongas aquí la service_role ni la secret key.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://rupbdqvbzaodmyeflooa.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ1cGJkcXZiemFvZG15ZWZsb29hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAyNDEwMjksImV4cCI6MjEwNTgxNzAyOX0.1XlDZ1xV-niuc4lVA7ERsueqC6EmN2wdXnLrn5Jvj-g',
  // Contacto visible para clientes, confirmado por Víctor el 21-12-2026.
  // Va en config porque la columna/RPC de Supabase aún no están activadas
  // (SQL v73 sin ejecutar): guardar en Perfil fallaba y no llegaba a clientes.
  CONTACT_PHONE: '645181229',
  CONTACT_EMAIL: ''
};
