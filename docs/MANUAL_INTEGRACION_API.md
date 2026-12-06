# Manual de Integración Técnica — API Billetes del Mundo (v1)

**Destinatario:** Equipos de Ingeniería / Proveedores de Software ERP y Sistemas Cambiarios  
**Objetivo:** Permitir que un sistema ERP consulte en tiempo real los billetes vigentes (anverso, reverso, año/serie de emisión y medidas de seguridad) a partir del código ISO de la moneda seleccionada por el cajero durante una operación de compra/venta.

---

## 1. Arquitectura de Integración (Dentro de la pantalla del ERP)

1. El cajero inicia una operación de cambio en el sistema ERP y selecciona la moneda (por ejemplo `USD`, `EUR`, `BRL`, `ARS`, `UYU`).
2. En esa misma pantalla de operación (al seleccionar la moneda o al presionar **"Ver billete vigente"**), el sistema realiza una petición HTTPS `GET` al endpoint por moneda:
   - `GET /api/public/currencies/{CODE}` (ej. `/api/public/currencies/USD`)
3. La API devuelve un JSON con todas las denominaciones vigentes, sus emisiones activas, las URLs `.webp` de anverso/reverso y las notas de seguridad (`infoSec`, cuando estén disponibles).
4. El programa ERP muestra las denominaciones y renderiza las imágenes directamente dentro de su propia interfaz.

> **Importante sobre vigencia:** El catálogo se mantiene curado centralmente. Las emisiones discontinuadas dejan de aparecer automáticamente en la API y las nuevas emisiones se incorporan sin que el cliente tenga que actualizar código ni desplegar versiones nuevas del ERP.

---

## 2. Entorno, Base URL y Requisitos de Red (Firewall / Proxy Corporativo)

En puestos conectados bajo redes corporativas o de corresponsalía financiera con firewall/proxy restringido, debe habilitarse salida **HTTPS (puerto 443, TLS 1.2+)** hacia los siguientes dos hosts:

| Propósito | Host |
|---|---|
| **API JSON** | `https://billetes-pro1.vercel.app` *(o dominio productivo definitivo informado al dar de alta la cuenta)* |
| **Imágenes CDN (.webp)** | `https://ihbcuymzbjjqs24e.public.blob.vercel-storage.com` |

### Notas para redes cerradas (cómo viaja la consulta por detrás)
Visualmente el cajero siempre ve los billetes **dentro de la pantalla del ERP**, pero según cómo esté diseñado internamente el software hay dos maneras de conectarse por red:
- **Si el servidor central del ERP hace la consulta (recomendado):** las PCs de cada puesto piden los datos al servidor interno de la aplicación y solo ese servidor necesita acceso HTTPS a nuestra API usando **una sola API Key**. Además, el servidor puede cachear las respuestas y evitar reglas de firewall en cada PC.
- **Si la app instalada en cada PC consulta directo por Internet:** en cada puesto deben estar habilitados por firewall los dos hosts indicados arriba. En este caso se recomienda asignar **una API Key por instalación/sucursal** (todas agrupadas bajo la cuenta corporativa del cliente) para controlar el uso y poder revocar una clave puntual sin afectar al resto.

---

## 3. Autenticación

Todos los endpoints requieren autenticación vía header HTTP **Bearer Token**:

```http
Authorization: Bearer bdm_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

- Las claves se entregan al administrador de la cuenta corporativa (formato `bdm_live_...`).
- **Nunca** exponer la API Key en código frontend público ni en repositorios de código fuente; almacenarla en configuración protegida del ERP o servidor.

### Códigos de estado HTTP

| Código | Significado | Acción sugerida en el ERP |
|---|---|---|
| `200 OK` | Consulta exitosa | Renderizar denominaciones e imágenes |
| `401 Unauthorized` | Falta el header `Authorization: Bearer ...`, la API Key fue revocada o la suscripción está inactiva | Mostrar aviso de credenciales inválidas / contactar soporte |
| `404 Not Found` | Código de moneda no soportado o sin billetes | Mostrar *"No hay imágenes registradas para esta moneda"* |
| `500 Internal Server Error` | Error temporal del servidor | Reintentar con backoff o mostrar fallback amigable sin bloquear la operación de caja |

---

## 4. Endpoints Disponibles

### 4.1. Consultar billetes vigentes por código de moneda ISO (Principal)

```http
GET /api/public/currencies/{code}
```

#### Parámetros
- **Path param `code`** *(obligatorio)*: Código ISO 4217 de 3 letras, insensible a mayúsculas/minúsculas (`USD`, `usd`, `EUR`, `BRL`, `ARS`, `UYU`, `GBP`, `CHF`, `PYG`, `CLP`, etc.).
- **Query param `summary=true`** *(opcional, recomendado para paso 1)*: Devuelve únicamente la lista liviana de denominaciones vigentes (sin URLs de imágenes), ideal para mostrar al cajero los botones disponibles y luego consultar solo el billete específico que seleccione.
- **Query param `denominacion`** *(opcional, recomendado para paso 2)*: Filtra por la denominación exacta o valor facial solicitado (coincidencia precisa por palabra/número, por ejemplo `?denominacion=2000` o `?denominacion=2000%20guaranies` devuelve solo `2000`, sin mezclar `20000`).

#### Ejemplo de flujo recomendado (en 2 pasos, mínimo consumo)
1. El cajero elige `PYG` → el ERP consulta `/api/public/currencies/PYG?summary=true` (~350 bytes) y muestra los botones `2000 guaranies`, `5000 guaranies`, etc.
2. El cajero hace clic solo en **`2000 guaranies`** → el ERP consulta `/api/public/currencies/PYG?denominacion=2000%20guaranies` y descarga únicamente la imagen de ese billete.

#### Ejemplo de Request
```bash
curl -X GET "https://billetes-pro1.vercel.app/api/public/currencies/USD" \
  -H "Authorization: Bearer bdm_live_TU_API_KEY"
```

#### Ejemplo de Response (`200 OK`)
```json
{
  "fuente": "Billetes del Mundo API v1",
  "moneda": "USD",
  "nombreMoneda": "Dólar estadounidense",
  "paisReferencia": "USA",
  "paisNombre": "Estados Unidos",
  "totalDenominaciones": 6,
  "billetes": [
    {
      "denominacion": "100 Dólares",
      "versiones": [
        {
          "anioEmision": "2013",
          "imagenFrente": "https://ihbcuymzbjjqs24e.public.blob.vercel-storage.com/billetes/usa/webp/...",
          "imagenDorso": "https://ihbcuymzbjjqs24e.public.blob.vercel-storage.com/billetes/usa/webp/...",
          "infoSec": {
            "titulo": "Medidas de seguridad",
            "contenido": "Banda de seguridad azul 3D, campana cambiante en el tintero...",
            "detalles": [
              {
                "imagen": "https://...",
                "texto": "Incline el billete para ver el movimiento de la banda 3D."
              }
            ]
          }
        }
      ]
    }
  ]
}
```

#### Descripción de campos clave
- `moneda`: Código ISO normalizado en mayúsculas.
- `nombreMoneda`: Nombre legible en español para mostrar en el título del visor.
- `billetes[]`: Lista de denominaciones vigentes de esa moneda.
  - `denominacion`: Etiqueta de valor facial (ej. `"100 Dólares"`, `"1000 Pesos"`, `"50 Euros"`).
  - `versiones[]`: Series o años de emisión actualmente vigentes para esa denominación.
    - `anioEmision`: Año o descripción de la serie (ej. `"2013"`, `"2024"`, `"actual"`).
    - `imagenFrente`: URL HTTPS directa de la imagen del anverso (formato `.webp`, o `.jpg`/`.png` en altas manuales).
    - `imagenDorso`: URL HTTPS directa de la imagen del reverso.
    - `infoSec` *(opcional, presente si hay guía cargada)*: Objeto con `titulo`, `contenido` (texto) y `detalles[]` (`{ imagen, texto }`).

---

### 4.2. Listar todas las monedas soportadas (136 códigos ISO)

Útil para precargar en el ERP qué monedas tienen visor disponible o construir un buscador interno.

```http
GET /api/public/currencies
```

- **Query param `q`** *(opcional)*: Filtra por código, nombre de moneda o país (insensible a tildes). Ej.: `?q=peso`.

#### Ejemplo de Response (`200 OK`)
```json
{
  "fuente": "Billetes del Mundo API v1",
  "totalMonedas": 136,
  "monedas": [
    {
      "codigo": "ARS",
      "nombre": "Peso argentino",
      "paisReferencia": "Argentina",
      "paisNombre": "Argentina",
      "totalDenominaciones": 8,
      "endpoint": "/api/public/currencies/ARS"
    },
    {
      "codigo": "BRL",
      "nombre": "Real brasileño",
      "paisReferencia": "Brasil",
      "paisNombre": "Brasil",
      "totalDenominaciones": 7,
      "endpoint": "/api/public/currencies/BRL"
    }
  ]
}
```

---

### 4.3. Endpoints alternativos por País (opcional)
En caso de requerir consultar por país específico en lugar de moneda ISO:
- `GET /api/public/billetes` — Lista todos los países disponibles.
- `GET /api/public/billetes/{pais}` — Devuelve los billetes vigentes del país indicado (ej. `Argentina`, `Brasil`, `Uruguay`).

---

## 5. Monedas frecuentes en plaza (Referencia rápida)

| Moneda en ERP | Código Endpoint | País de referencia |
|---|---|---|
| Dólar estadounidense | `/api/public/currencies/USD` | Estados Unidos |
| Euro | `/api/public/currencies/EUR` | Zona Euro |
| Peso uruguayo | `/api/public/currencies/UYU` | Uruguay |
| Peso argentino | `/api/public/currencies/ARS` | Argentina |
| Real brasileño | `/api/public/currencies/BRL` | Brasil |
| Guaraní paraguayo | `/api/public/currencies/PYG` | Paraguay |
| Peso chileno | `/api/public/currencies/CLP` | Chile |
| Sol peruano | `/api/public/currencies/PEN` | Perú |
| Peso mexicano | `/api/public/currencies/MXN` | México |
| Libra esterlina | `/api/public/currencies/GBP` | Reino Unido |
| Franco suizo | `/api/public/currencies/CHF` | Suiza |
| Dólar canadiense | `/api/public/currencies/CAD` | Canadá |
| Yen japonés | `/api/public/currencies/JPY` | Japón |
| Yuan chino | `/api/public/currencies/CNY` | China |

*(El catálogo cubre **136 códigos ISO 4217** en total; consultar `GET /api/public/currencies` para obtener la lista completa actualizada.)*

---

## 6. Buenas Prácticas para ERP Windows / Desktop / Web

1. **Timeouts no bloqueantes:** Configurar un timeout máximo de **5 segundos** en el cliente HTTP. La ventana de billetes nunca debe trabar ni bloquear la operación de compra/venta si hay un corte momentáneo de red.
2. **Caché local recomendada:**
   - La API responde con `Cache-Control: private, max-age=300, stale-while-revalidate=600`.
   - Cachear el JSON por moneda al menos **5 a 30 minutos** en memoria/disco del ERP (o en el servidor central), y cachear las imágenes `.webp` descargadas en disco local de la PC por nombre de URL. De ese modo, las consultas repetidas de `USD` o `BRL` durante el turno serán instantáneas (`0 ms` de descarga).
3. **Renderizado de imágenes `.webp` en aplicaciones Windows (.NET / WinForms / WPF):**
   - La mayoría de las imágenes están optimizadas en formato **WebP** (~200 KB promedio).
   - Controles legacy de .NET Framework (`System.Windows.Forms.PictureBox` / `System.Drawing.Image`) no decodifican `.webp` de forma nativa. Si el ERP usa WinForms/WPF clásico, renderizar la vista con **WebView2 (Edge)**, **SkiaSharp**, **ImageMagick (`Magick.NET`)** o **Imazen.WebP** para soportar `.webp`, `.jpg` y `.png` sin errores.
4. **Descarga bajo demanda (Lazy Loading):** Mostrar primero la lista de denominaciones del JSON (~3.5 KB promedio) y descargar la imagen de anverso/reverso cuando el cajero abre o selecciona la denominación (o precargar solo la moneda seleccionada), evitando descargar todos los países al iniciar el ERP.

---

## 7. Ejemplos de Código

### C# (.NET `HttpClient`)

```csharp
using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Threading.Tasks;

public class BilletesApiClient
{
    private readonly HttpClient _http;

    public BilletesApiClient(string baseUrl, string apiKey)
    {
        _http = new HttpClient
        {
            BaseAddress = new Uri(baseUrl.TrimEnd('/') + "/"),
            Timeout = TimeSpan.FromSeconds(5)
        };
        _http.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", apiKey);
    }

    public async Task<CurrencyBilletesResponse?> GetByCurrencyAsync(
        string currencyCode,
        string? denominacion = null)
    {
        var path = $"api/public/currencies/{Uri.EscapeDataString(currencyCode)}";
        if (!string.IsNullOrWhiteSpace(denominacion))
        {
            path += $"?denominacion={Uri.EscapeDataString(denominacion)}";
        }

        using var response = await _http.GetAsync(path);
        if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
            return null;

        response.EnsureSuccessStatusCode();
        var json = await response.Content.ReadAsStringAsync();

        return JsonSerializer.Deserialize<CurrencyBilletesResponse>(
            json,
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true }
        );
    }
}

public record CurrencyBilletesResponse(
    string Fuente,
    string Moneda,
    string NombreMoneda,
    string PaisReferencia,
    string PaisNombre,
    int TotalDenominaciones,
    List<BilleteDto> Billetes
);

public record BilleteDto(
    string Denominacion,
    List<BilleteVersionDto> Versiones
);

public record BilleteVersionDto(
    string AnioEmision,
    string ImagenFrente,
    string ImagenDorso,
    InfoSecDto? InfoSec
);

public record InfoSecDto(
    string Titulo,
    string? Contenido,
    List<InfoSecDetalleDto>? Detalles
);

public record InfoSecDetalleDto(string Imagen, string Texto);
```

### JavaScript / TypeScript (`fetch`)

```ts
export async function fetchBilletesPorMoneda(
  currencyCode: string,
  apiKey: string,
  denominacion?: string
) {
  const url = new URL(
    `https://billetes-pro1.vercel.app/api/public/currencies/${encodeURIComponent(currencyCode)}`
  );
  if (denominacion) {
    url.searchParams.set('denominacion', denominacion);
  }

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(5000),
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Error API Billetes: HTTP ${res.status}`);
  }

  return res.json();
}
```

---

## 8. Checklist de Puesta en Producción

- [ ] Recibir API Key(s) emitida(s) desde el panel corporativo.
- [ ] Confirmar apertura HTTPS (`443`) hacia el host de API y el host de imágenes `.webp` si la red usa firewall estricto.
- [ ] Probar `GET /api/public/currencies/USD`, `BRL`, `ARS`, `EUR` y `UYU` desde entorno de QA.
- [ ] Verificar decodificación de imágenes `.webp` en las PCs objetivo (Windows).
- [ ] Implementar caché local + timeout de 5s para que el módulo nunca afecte la operatividad de caja.
