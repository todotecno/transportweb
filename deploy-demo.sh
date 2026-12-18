#!/bin/bash
# deploy-demo.sh - Script completo para preparar y deployar demo a Vercel
# Ejecutar localmente

set -e

echo "🚀 TransportWeb Demo Deploy Script"
echo "=================================="
echo ""

# Verificar si estamos en un repo con git
if [ ! -d .git ]; then
  echo "❌ Este directorio no es un repo git"
  exit 1
fi

# Paso 1: Verificar .env.local
echo "📋 Paso 1: Verificar .env.local"
if [ ! -f .env.local ]; then
  echo "   ⚠️  .env.local no existe. Copiando desde .env.example..."
  cp .env.example .env.local
  echo "   ✅ Edita .env.local con tus valores antes de continuar"
  echo "   📝 Variables a configurar:"
  echo "     - DEV_SESSION_SECRET (min 32 caracteres)"
  echo "     - DATABASE_URL (URL de tu base Neon)"
fi

# Paso 2: Verificar DEV_SESSION_SECRET
echo ""
echo "📋 Paso 2: Verificar DEV_SESSION_SECRET"
if ! grep -q "DEV_SESSION_SECRET" .env.local; then
  echo "   ⚠️  DEV_SESSION_SECRET no está configurado"
  read -p "   Ingresá un valor (min 32 caracteres): " SESSION_SECRET
  if [ ${#SESSION_SECRET} -lt 32 ]; then
    echo "   ❌ El secreto debe tener al menos 32 caracteres"
    exit 1
  fi
  # Agregar al archivo
  echo "DEV_SESSION_SECRET=$SESSION_SECRET" >> .env.local
  echo "   ✅ DEV_SESSION_SECRET configurado"
else
  echo "   ✅ DEV_SESSION_SECRET ya existe"
fi

# Paso 3: Verificar DATABASE_URL
echo ""
echo "📋 Paso 3: Verificar DATABASE_URL"
if ! grep -q "DATABASE_URL" .env.local; then
  echo "   ⚠️  DATABASE_URL no está configurado"
  read -p "   Ingresá la URL de tu base Neon (formato: postgresql://...): " DB_URL
  echo "DATABASE_URL=$DB_URL" >> .env.local
  echo "   ✅ DATABASE_URL configurado"
else
  echo "   ✅ DATABASE_URL ya existe"
fi

echo ""
echo "📋 Paso 4: Configuración completada"
echo "=================================="
echo ""
echo "📝 Variables en .env.local:"
grep -v "^#" .env.local | grep -v "^$" || echo "   (vacío)"
echo ""
echo ""
echo "🚀 Próximos pasos:"
echo "   1. Verificá que tus env vars sean correctos en .env.local"
echo "   2. Ejecutá: npm run build"
echo "   3. Si el build pasa, ejecutá: vercel --prod"
echo ""
echo "   Alternativa: npm run build && vercel --prod"
echo ""