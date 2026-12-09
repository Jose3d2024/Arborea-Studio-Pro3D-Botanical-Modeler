# Reglas Obligatorias (Ahorro de tokens)

- Nunca leas archivos completos con `Read`. Usa siempre `Grep` con `-C 15` o `Read` con `offset` y un `limit` máximo de 80 líneas.
- No ejecutes `npm run lint` ni scripts con salida larga sin usar `| tail -n 10` (o equivalente).
- Sé telegráfico en tus respuestas (máximo 4 líneas).
