
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "anuncios_duo": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"cuenta_riot_id": number,"id": number,"microfono": boolean,"nota": string | null,"perfil_id": string,"retirado_en": string | null,"rol": string,"roles_buscados": (string)[],"vence_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"cuenta_riot_id": number,"id"?: never,"microfono": boolean,"nota"?: string | null,"perfil_id": string,"retirado_en"?: string | null,"rol": string,"roles_buscados": (string)[],"vence_en": string
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"cuenta_riot_id"?: number,"id"?: never,"microfono"?: boolean,"nota"?: string | null,"perfil_id"?: string,"retirado_en"?: string | null,"rol"?: string,"roles_buscados"?: (string)[],"vence_en"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "anuncios_duo_cuenta_riot_id_fkey"
      columns: ["cuenta_riot_id"]
isOneToOne: false
      referencedRelation: "cuentas_riot"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "anuncios_duo_cuenta_riot_id_fkey"
      columns: ["cuenta_riot_id"]
isOneToOne: false
      referencedRelation: "ladder_soloq"
      referencedColumns: ["cuenta_id"]
    },{
      foreignKeyName: "anuncios_duo_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"anuncios_equipos": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"creado_por": string,"descripcion": string,"equipo_id": number,"id": number,"idiomas": (string)[],"rango_max_id": number | null,"rango_min_id": number | null,"roles": (string)[],"servidores": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por": string,"descripcion": string,"equipo_id": number,"id"?: never,"idiomas"?: (string)[],"rango_max_id"?: number | null,"rango_min_id"?: number | null,"roles": (string)[],"servidores": (string)[]
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por"?: string,"descripcion"?: string,"equipo_id"?: number,"id"?: never,"idiomas"?: (string)[],"rango_max_id"?: number | null,"rango_min_id"?: number | null,"roles"?: (string)[],"servidores"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "anuncios_equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "anuncios_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: true
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "anuncios_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: true
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "anuncios_equipos_rango_max_id_fkey"
      columns: ["rango_max_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "anuncios_equipos_rango_min_id_fkey"
      columns: ["rango_min_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    }
                  ]
                },"apelaciones": {
                  Row: {
                    "creado_en": string,"creado_por": string,"descripcion": string,"estado": string,"id": number,"participante_id": number,"partido_id": number,"respuesta": string | null,"resuelta_en": string | null,"resuelta_por": string | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"creado_por": string,"descripcion": string,"estado"?: string,"id"?: never,"participante_id": number,"partido_id": number,"respuesta"?: string | null,"resuelta_en"?: string | null,"resuelta_por"?: string | null,"tipo": string
                  }
                  Update: {
                    "creado_en"?: string,"creado_por"?: string,"descripcion"?: string,"estado"?: string,"id"?: never,"participante_id"?: number,"partido_id"?: number,"respuesta"?: string | null,"resuelta_en"?: string | null,"resuelta_por"?: string | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "apelaciones_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apelaciones_participante_id_fkey"
      columns: ["participante_id"]
isOneToOne: false
      referencedRelation: "clasificaciones"
      referencedColumns: ["participante_id"]
    },{
      foreignKeyName: "apelaciones_participante_id_fkey"
      columns: ["participante_id"]
isOneToOne: false
      referencedRelation: "participantes_etapa"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apelaciones_partido_id_fkey"
      columns: ["partido_id"]
isOneToOne: false
      referencedRelation: "partidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apelaciones_resuelta_por_fkey"
      columns: ["resuelta_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bloqueos": {
                  Row: {
                    "bloqueado_id": string,"creado_en": string,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bloqueado_id": string,"creado_en"?: string,"perfil_id": string
                  }
                  Update: {
                    "bloqueado_id"?: string,"creado_en"?: string,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bloqueos_bloqueado_id_fkey"
      columns: ["bloqueado_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bloqueos_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bloques_disponibilidad": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"estado": string,"fin_en": string,"id": number,"inicio_en": string,"nota": string | null,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"estado": string,"fin_en": string,"id"?: never,"inicio_en": string,"nota"?: string | null,"perfil_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"estado"?: string,"fin_en"?: string,"id"?: never,"inicio_en"?: string,"nota"?: string | null,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bloques_disponibilidad_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"checkins_partido": {
                  Row: {
                    "creado_en": string,"participante_id": number,"partido_id": number,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"participante_id": number,"partido_id": number,"perfil_id": string
                  }
                  Update: {
                    "creado_en"?: string,"participante_id"?: number,"partido_id"?: number,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkins_partido_participante_id_fkey"
      columns: ["participante_id"]
isOneToOne: false
      referencedRelation: "clasificaciones"
      referencedColumns: ["participante_id"]
    },{
      foreignKeyName: "checkins_partido_participante_id_fkey"
      columns: ["participante_id"]
isOneToOne: false
      referencedRelation: "participantes_etapa"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkins_partido_partido_id_fkey"
      columns: ["partido_id"]
isOneToOne: false
      referencedRelation: "partidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkins_partido_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contratos_equipos": {
                  Row: {
                    "antes_de_tiempo": boolean | null,"creado_en": string,"creado_por": string,"equipo_id": number,"id": number,"inicia_en": string,"invitacion_id": number,"motivo_salida": string | null,"perfil_id": string,"salida_en": string | null,"termina_el": string | null,"torneos": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "antes_de_tiempo"?: boolean | null,"creado_en"?: string,"creado_por": string,"equipo_id": number,"id"?: never,"inicia_en"?: string,"invitacion_id": number,"motivo_salida"?: string | null,"perfil_id": string,"salida_en"?: string | null,"termina_el"?: string | null,"torneos"?: number | null
                  }
                  Update: {
                    "antes_de_tiempo"?: boolean | null,"creado_en"?: string,"creado_por"?: string,"equipo_id"?: number,"id"?: never,"inicia_en"?: string,"invitacion_id"?: number,"motivo_salida"?: string | null,"perfil_id"?: string,"salida_en"?: string | null,"termina_el"?: string | null,"torneos"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contratos_equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contratos_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contratos_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "contratos_equipos_invitacion_id_fkey"
      columns: ["invitacion_id"]
isOneToOne: true
      referencedRelation: "invitaciones_equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contratos_equipos_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conversaciones": {
                  Row: {
                    "creado_en": string,"equipo_id": number | null,"id": number,"perfil_a_id": string | null,"perfil_b_id": string | null,"scrim_id": number | null,"tipo": string,"ultimo_mensaje_en": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"equipo_id"?: number | null,"id"?: never,"perfil_a_id"?: string | null,"perfil_b_id"?: string | null,"scrim_id"?: number | null,"tipo": string,"ultimo_mensaje_en"?: string | null
                  }
                  Update: {
                    "creado_en"?: string,"equipo_id"?: number | null,"id"?: never,"perfil_a_id"?: string | null,"perfil_b_id"?: string | null,"scrim_id"?: number | null,"tipo"?: string,"ultimo_mensaje_en"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversaciones_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: true
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversaciones_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: true
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "conversaciones_perfil_a_id_fkey"
      columns: ["perfil_a_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversaciones_perfil_b_id_fkey"
      columns: ["perfil_b_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversaciones_scrim_id_fkey"
      columns: ["scrim_id"]
isOneToOne: true
      referencedRelation: "scrims"
      referencedColumns: ["id"]
    }
                  ]
                },"cuentas_riot": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"creado_por": string,"derrotas": number | null,"etiqueta": string,"id": number,"metodo_verificacion": string | null,"nombre_juego": string,"partidas_recientes": NonNullable<Json>,"perfil_id": string | null,"puntos_liga": number | null,"puuid": string,"rango_actualizado_en": string | null,"rango_id": number | null,"rango_pedido_en": string | null,"region": string,"verificada_en": string | null,"victorias": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por": string,"derrotas"?: number | null,"etiqueta": string,"id"?: never,"metodo_verificacion"?: string | null,"nombre_juego": string,"partidas_recientes"?: NonNullable<Json>,"perfil_id"?: string | null,"puntos_liga"?: number | null,"puuid": string,"rango_actualizado_en"?: string | null,"rango_id"?: number | null,"rango_pedido_en"?: string | null,"region": string,"verificada_en"?: string | null,"victorias"?: number | null
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por"?: string,"derrotas"?: number | null,"etiqueta"?: string,"id"?: never,"metodo_verificacion"?: string | null,"nombre_juego"?: string,"partidas_recientes"?: NonNullable<Json>,"perfil_id"?: string | null,"puntos_liga"?: number | null,"puuid"?: string,"rango_actualizado_en"?: string | null,"rango_id"?: number | null,"rango_pedido_en"?: string | null,"region"?: string,"verificada_en"?: string | null,"victorias"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cuentas_riot_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cuentas_riot_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cuentas_riot_rango_id_fkey"
      columns: ["rango_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cuentas_riot_region_fk"
      columns: ["region"]
isOneToOne: false
      referencedRelation: "servidores"
      referencedColumns: ["codigo"]
    }
                  ]
                },"discord_perfiles": {
                  Row: {
                    "actualizado_en": string,"mostrar": boolean,"perfil_id": string,"usuario": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"mostrar"?: boolean,"perfil_id": string,"usuario": string
                  }
                  Update: {
                    "actualizado_en"?: string,"mostrar"?: boolean,"perfil_id"?: string,"usuario"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discord_perfiles_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: true
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"enlaces_invitacion_equipos": {
                  Row: {
                    "caduca_en": string | null,"codigo": string,"creado_en": string,"creado_por": string,"desactivado_en": string | null,"desactivado_por": string | null,"equipo_id": number,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "caduca_en"?: string | null,"codigo": string,"creado_en"?: string,"creado_por": string,"desactivado_en"?: string | null,"desactivado_por"?: string | null,"equipo_id": number,"id"?: never
                  }
                  Update: {
                    "caduca_en"?: string | null,"codigo"?: string,"creado_en"?: string,"creado_por"?: string,"desactivado_en"?: string | null,"desactivado_por"?: string | null,"equipo_id"?: number,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "enlaces_invitacion_equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enlaces_invitacion_equipos_desactivado_por_fkey"
      columns: ["desactivado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enlaces_invitacion_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enlaces_invitacion_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    }
                  ]
                },"entradas_enlaces_invitacion": {
                  Row: {
                    "creado_en": string,"enlace_id": number,"id": number,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"enlace_id": number,"id"?: never,"perfil_id": string
                  }
                  Update: {
                    "creado_en"?: string,"enlace_id"?: number,"id"?: never,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entradas_enlaces_invitacion_enlace_id_fkey"
      columns: ["enlace_id"]
isOneToOne: false
      referencedRelation: "enlaces_invitacion_equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entradas_enlaces_invitacion_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipos": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"creado_por": string,"disuelto_en": string | null,"enfoque": string,"id": number,"logo_ruta": string | null,"nombre": string,"slug": string,"tag": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por": string,"disuelto_en"?: string | null,"enfoque"?: string,"id"?: never,"logo_ruta"?: string | null,"nombre": string,"slug": string,"tag"?: string | null
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por"?: string,"disuelto_en"?: string | null,"enfoque"?: string,"id"?: never,"logo_ruta"?: string | null,"nombre"?: string,"slug"?: string,"tag"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipos_servidores": {
                  Row: {
                    "creado_en": string,"equipo_id": number,"servidor": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"equipo_id": number,"servidor": string
                  }
                  Update: {
                    "creado_en"?: string,"equipo_id"?: number,"servidor"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipos_servidores_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipos_servidores_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "equipos_servidores_servidor_fkey"
      columns: ["servidor"]
isOneToOne: false
      referencedRelation: "servidores"
      referencedColumns: ["codigo"]
    }
                  ]
                },"etapas": {
                  Row: {
                    "actualizado_en": string,"clasifican": number | null,"creado_en": string,"creado_por": string,"estado": string,"gran_final_reinicio": boolean | null,"grupos": number | null,"id": number,"mejor_de": number,"mejor_de_final": number,"numero": number,"rondas": number | null,"tipo": string,"torneo_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"clasifican"?: number | null,"creado_en"?: string,"creado_por": string,"estado"?: string,"gran_final_reinicio"?: boolean | null,"grupos"?: number | null,"id"?: never,"mejor_de": number,"mejor_de_final": number,"numero": number,"rondas"?: number | null,"tipo": string,"torneo_id": number
                  }
                  Update: {
                    "actualizado_en"?: string,"clasifican"?: number | null,"creado_en"?: string,"creado_por"?: string,"estado"?: string,"gran_final_reinicio"?: boolean | null,"grupos"?: number | null,"id"?: never,"mejor_de"?: number,"mejor_de_final"?: number,"numero"?: number,"rondas"?: number | null,"tipo"?: string,"torneo_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "etapas_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "etapas_torneo_id_fkey"
      columns: ["torneo_id"]
isOneToOne: false
      referencedRelation: "torneos"
      referencedColumns: ["id"]
    }
                  ]
                },"eventos_equipos": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"creado_por": string,"equipo_id": number,"fin_en": string,"id": number,"inicio_en": string,"nota": string | null,"titulo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por": string,"equipo_id": number,"fin_en": string,"id"?: never,"inicio_en": string,"nota"?: string | null,"titulo": string
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"creado_por"?: string,"equipo_id"?: number,"fin_en"?: string,"id"?: never,"inicio_en"?: string,"nota"?: string | null,"titulo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "eventos_equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "eventos_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "eventos_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    }
                  ]
                },"fichas_jugadores": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"disponibilidad": (string)[],"nota": string | null,"perfil_id": string,"roles": (string)[],"servidores": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"disponibilidad"?: (string)[],"nota"?: string | null,"perfil_id": string,"roles": (string)[],"servidores": (string)[]
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"disponibilidad"?: (string)[],"nota"?: string | null,"perfil_id"?: string,"roles"?: (string)[],"servidores"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "fichas_jugadores_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: true
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"inscripciones": {
                  Row: {
                    "cancelada_en": string | null,"capitan_id": string,"creado_en": string,"equipo_id": number,"estado": string,"id": number,"lugar": number | null,"torneo_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelada_en"?: string | null,"capitan_id": string,"creado_en"?: string,"equipo_id": number,"estado"?: string,"id"?: never,"lugar"?: number | null,"torneo_id": number
                  }
                  Update: {
                    "cancelada_en"?: string | null,"capitan_id"?: string,"creado_en"?: string,"equipo_id"?: number,"estado"?: string,"id"?: never,"lugar"?: number | null,"torneo_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "inscripciones_capitan_id_fkey"
      columns: ["capitan_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "inscripciones_torneo_id_fkey"
      columns: ["torneo_id"]
isOneToOne: false
      referencedRelation: "torneos"
      referencedColumns: ["id"]
    }
                  ]
                },"inscripciones_jugadores": {
                  Row: {
                    "creado_en": string,"cuenta_riot_id": number,"id": number,"inscripcion_id": number,"jugador_id": string,"rango_actualizado_en": string | null,"rango_id": number | null,"retirado_en": string | null,"rol_juego": string,"tipo": string,"torneo_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"cuenta_riot_id": number,"id"?: never,"inscripcion_id": number,"jugador_id": string,"rango_actualizado_en"?: string | null,"rango_id"?: number | null,"retirado_en"?: string | null,"rol_juego": string,"tipo": string,"torneo_id": number
                  }
                  Update: {
                    "creado_en"?: string,"cuenta_riot_id"?: number,"id"?: never,"inscripcion_id"?: number,"jugador_id"?: string,"rango_actualizado_en"?: string | null,"rango_id"?: number | null,"retirado_en"?: string | null,"rol_juego"?: string,"tipo"?: string,"torneo_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "inscripciones_jugadores_cuenta_riot_id_fkey"
      columns: ["cuenta_riot_id"]
isOneToOne: false
      referencedRelation: "cuentas_riot"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_jugadores_cuenta_riot_id_fkey"
      columns: ["cuenta_riot_id"]
isOneToOne: false
      referencedRelation: "ladder_soloq"
      referencedColumns: ["cuenta_id"]
    },{
      foreignKeyName: "inscripciones_jugadores_inscripcion_fk"
      columns: ["inscripcion_id","torneo_id"]
isOneToOne: false
      referencedRelation: "inscripciones"
      referencedColumns: ["id","torneo_id"]
    },{
      foreignKeyName: "inscripciones_jugadores_jugador_id_fkey"
      columns: ["jugador_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_jugadores_rango_id_fkey"
      columns: ["rango_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    }
                  ]
                },"invitaciones_equipos": {
                  Row: {
                    "contrato_hasta": string | null,"contrato_torneos": number | null,"creado_en": string,"creado_por": string,"equipo_id": number,"estado": string,"id": number,"nota": string | null,"perfil_id": string,"respondida_en": string | null,"rol_juego": string | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contrato_hasta"?: string | null,"contrato_torneos"?: number | null,"creado_en"?: string,"creado_por": string,"equipo_id": number,"estado"?: string,"id"?: never,"nota"?: string | null,"perfil_id": string,"respondida_en"?: string | null,"rol_juego"?: string | null,"tipo": string
                  }
                  Update: {
                    "contrato_hasta"?: string | null,"contrato_torneos"?: number | null,"creado_en"?: string,"creado_por"?: string,"equipo_id"?: number,"estado"?: string,"id"?: never,"nota"?: string | null,"perfil_id"?: string,"respondida_en"?: string | null,"rol_juego"?: string | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitaciones_equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitaciones_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitaciones_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "invitaciones_equipos_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"jugadores_equipos": {
                  Row: {
                    "cargo": string | null,"creado_en": string,"creado_por": string,"equipo_id": number,"es_capitan": boolean,"id": number,"perfil_id": string,"rol_juego": string | null,"salida_en": string | null,"salida_por": string | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cargo"?: string | null,"creado_en"?: string,"creado_por": string,"equipo_id": number,"es_capitan"?: boolean,"id"?: never,"perfil_id": string,"rol_juego"?: string | null,"salida_en"?: string | null,"salida_por"?: string | null,"tipo": string
                  }
                  Update: {
                    "cargo"?: string | null,"creado_en"?: string,"creado_por"?: string,"equipo_id"?: number,"es_capitan"?: boolean,"id"?: never,"perfil_id"?: string,"rol_juego"?: string | null,"salida_en"?: string | null,"salida_por"?: string | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jugadores_equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jugadores_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jugadores_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "jugadores_equipos_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jugadores_equipos_salida_por_fkey"
      columns: ["salida_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lecturas_conversacion": {
                  Row: {
                    "conversacion_id": number,"leido_hasta_id": number,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversacion_id": number,"leido_hasta_id": number,"perfil_id": string
                  }
                  Update: {
                    "conversacion_id"?: number,"leido_hasta_id"?: number,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lecturas_conversacion_conversacion_id_fkey"
      columns: ["conversacion_id"]
isOneToOne: false
      referencedRelation: "conversaciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lecturas_conversacion_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"mensajes": {
                  Row: {
                    "autor_id": string,"conversacion_id": number,"creado_en": string,"id": number,"texto": string
                  }
                  ComputedFields: never
                  Insert: {
                    "autor_id": string,"conversacion_id": number,"creado_en"?: string,"id"?: never,"texto": string
                  }
                  Update: {
                    "autor_id"?: string,"conversacion_id"?: number,"creado_en"?: string,"id"?: never,"texto"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mensajes_autor_id_fkey"
      columns: ["autor_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_conversacion_id_fkey"
      columns: ["conversacion_id"]
isOneToOne: false
      referencedRelation: "conversaciones"
      referencedColumns: ["id"]
    }
                  ]
                },"mensajes_ticket": {
                  Row: {
                    "autor_id": string,"creado_en": string,"de_admin": boolean,"id": number,"texto": string,"ticket_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "autor_id": string,"creado_en"?: string,"de_admin": boolean,"id"?: never,"texto": string,"ticket_id": number
                  }
                  Update: {
                    "autor_id"?: string,"creado_en"?: string,"de_admin"?: boolean,"id"?: never,"texto"?: string,"ticket_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "mensajes_ticket_autor_id_fkey"
      columns: ["autor_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_ticket_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets_soporte"
      referencedColumns: ["id"]
    }
                  ]
                },"notificaciones": {
                  Row: {
                    "creado_en": string,"id": number,"inscripcion_jugador_id": number | null,"invitacion_id": number | null,"leida_en": string | null,"pago_premio_id": number | null,"partido_id": number | null,"perfil_id": string,"postulacion_duo_id": number | null,"postulacion_equipo_id": number | null,"riot_id": string | null,"scrim_id": number | null,"ticket_id": number | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"id"?: never,"inscripcion_jugador_id"?: number | null,"invitacion_id"?: number | null,"leida_en"?: string | null,"pago_premio_id"?: number | null,"partido_id"?: number | null,"perfil_id": string,"postulacion_duo_id"?: number | null,"postulacion_equipo_id"?: number | null,"riot_id"?: string | null,"scrim_id"?: number | null,"ticket_id"?: number | null,"tipo": string
                  }
                  Update: {
                    "creado_en"?: string,"id"?: never,"inscripcion_jugador_id"?: number | null,"invitacion_id"?: number | null,"leida_en"?: string | null,"pago_premio_id"?: number | null,"partido_id"?: number | null,"perfil_id"?: string,"postulacion_duo_id"?: number | null,"postulacion_equipo_id"?: number | null,"riot_id"?: string | null,"scrim_id"?: number | null,"ticket_id"?: number | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notificaciones_inscripcion_jugador_id_fkey"
      columns: ["inscripcion_jugador_id"]
isOneToOne: true
      referencedRelation: "inscripciones_jugadores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_invitacion_id_fkey"
      columns: ["invitacion_id"]
isOneToOne: true
      referencedRelation: "invitaciones_equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_pago_premio_id_fkey"
      columns: ["pago_premio_id"]
isOneToOne: false
      referencedRelation: "pagos_premios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_partido_id_fkey"
      columns: ["partido_id"]
isOneToOne: false
      referencedRelation: "partidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_postulacion_duo_id_fkey"
      columns: ["postulacion_duo_id"]
isOneToOne: false
      referencedRelation: "postulaciones_duo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_postulacion_equipo_id_fkey"
      columns: ["postulacion_equipo_id"]
isOneToOne: false
      referencedRelation: "postulaciones_equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_scrim_id_fkey"
      columns: ["scrim_id"]
isOneToOne: false
      referencedRelation: "scrims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets_soporte"
      referencedColumns: ["id"]
    }
                  ]
                },"pagos_premios": {
                  Row: {
                    "actualizado_en": string,"anulado_en": string | null,"beneficiario_id": string,"comprobante_ruta": string | null,"creado_en": string,"estado": string,"id": number,"inscripcion_id": number,"moneda": string,"monto_centavos": number,"pagado_en": string | null,"pagado_por": string | null,"premio_torneo_id": number,"torneo_id": number,"verificado_en": string | null,"verificado_por": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"anulado_en"?: string | null,"beneficiario_id": string,"comprobante_ruta"?: string | null,"creado_en"?: string,"estado"?: string,"id"?: never,"inscripcion_id": number,"moneda"?: string,"monto_centavos": number,"pagado_en"?: string | null,"pagado_por"?: string | null,"premio_torneo_id": number,"torneo_id": number,"verificado_en"?: string | null,"verificado_por"?: string | null
                  }
                  Update: {
                    "actualizado_en"?: string,"anulado_en"?: string | null,"beneficiario_id"?: string,"comprobante_ruta"?: string | null,"creado_en"?: string,"estado"?: string,"id"?: never,"inscripcion_id"?: number,"moneda"?: string,"monto_centavos"?: number,"pagado_en"?: string | null,"pagado_por"?: string | null,"premio_torneo_id"?: number,"torneo_id"?: number,"verificado_en"?: string | null,"verificado_por"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pagos_premios_beneficiario_id_fkey"
      columns: ["beneficiario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_premios_inscripcion_fk"
      columns: ["inscripcion_id","torneo_id"]
isOneToOne: false
      referencedRelation: "inscripciones"
      referencedColumns: ["id","torneo_id"]
    },{
      foreignKeyName: "pagos_premios_pagado_por_fkey"
      columns: ["pagado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_premios_premio_fk"
      columns: ["premio_torneo_id","torneo_id"]
isOneToOne: false
      referencedRelation: "premios_torneo"
      referencedColumns: ["id","torneo_id"]
    },{
      foreignKeyName: "pagos_premios_verificado_por_fkey"
      columns: ["verificado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"participantes_etapa": {
                  Row: {
                    "creado_en": string,"desempate": number | null,"etapa_id": number,"grupo": number | null,"id": number,"inscripcion_id": number,"semilla": number,"torneo_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"desempate"?: number | null,"etapa_id": number,"grupo"?: number | null,"id"?: never,"inscripcion_id": number,"semilla": number,"torneo_id": number
                  }
                  Update: {
                    "creado_en"?: string,"desempate"?: number | null,"etapa_id"?: number,"grupo"?: number | null,"id"?: never,"inscripcion_id"?: number,"semilla"?: number,"torneo_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "participantes_etapa_etapa_fk"
      columns: ["etapa_id","torneo_id"]
isOneToOne: false
      referencedRelation: "etapas"
      referencedColumns: ["id","torneo_id"]
    },{
      foreignKeyName: "participantes_etapa_inscripcion_fk"
      columns: ["inscripcion_id","torneo_id"]
isOneToOne: false
      referencedRelation: "inscripciones"
      referencedColumns: ["id","torneo_id"]
    }
                  ]
                },"partidos": {
                  Row: {
                    "actualizado_en": string,"confirmado_en": string | null,"confirmado_por": string | null,"creado_en": string,"estado": string,"etapa_id": number,"ganador_id": number | null,"grupo": number | null,"id": number,"juegos_a": number | null,"juegos_b": number | null,"lado_ganador": string | null,"lado_perdedor": string | null,"listo_en": string | null,"llave": string,"mejor_de": number,"motivo_revision": string | null,"participante_a_id": number | null,"participante_b_id": number | null,"por_ausencia": boolean,"posicion": number,"programado_en": string | null,"ronda": number,"siguiente_ganador_id": number | null,"siguiente_perdedor_id": number | null,"torneo_id": number,"checkin_abre_en": string | null,"checkin_cierra_en": string | null,"hora_del_partido": string | null,"reportar_antes_de": string | null
                  }
                  ComputedFields: "checkin_abre_en" | "checkin_cierra_en" | "hora_del_partido" | "reportar_antes_de"
                  Insert: {
                    "actualizado_en"?: string,"confirmado_en"?: string | null,"confirmado_por"?: string | null,"creado_en"?: string,"estado"?: string,"etapa_id": number,"ganador_id"?: number | null,"grupo"?: number | null,"id"?: never,"juegos_a"?: number | null,"juegos_b"?: number | null,"lado_ganador"?: string | null,"lado_perdedor"?: string | null,"listo_en"?: string | null,"llave"?: string,"mejor_de": number,"motivo_revision"?: string | null,"participante_a_id"?: number | null,"participante_b_id"?: number | null,"por_ausencia"?: boolean,"posicion": number,"programado_en"?: string | null,"ronda": number,"siguiente_ganador_id"?: number | null,"siguiente_perdedor_id"?: number | null,"torneo_id": number
                  }
                  Update: {
                    "actualizado_en"?: string,"confirmado_en"?: string | null,"confirmado_por"?: string | null,"creado_en"?: string,"estado"?: string,"etapa_id"?: number,"ganador_id"?: number | null,"grupo"?: number | null,"id"?: never,"juegos_a"?: number | null,"juegos_b"?: number | null,"lado_ganador"?: string | null,"lado_perdedor"?: string | null,"listo_en"?: string | null,"llave"?: string,"mejor_de"?: number,"motivo_revision"?: string | null,"participante_a_id"?: number | null,"participante_b_id"?: number | null,"por_ausencia"?: boolean,"posicion"?: number,"programado_en"?: string | null,"ronda"?: number,"siguiente_ganador_id"?: number | null,"siguiente_perdedor_id"?: number | null,"torneo_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "partidos_confirmado_por_fkey"
      columns: ["confirmado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partidos_etapa_fk"
      columns: ["etapa_id","torneo_id"]
isOneToOne: false
      referencedRelation: "etapas"
      referencedColumns: ["id","torneo_id"]
    },{
      foreignKeyName: "partidos_ganador_fk"
      columns: ["ganador_id","etapa_id"]
isOneToOne: false
      referencedRelation: "clasificaciones"
      referencedColumns: ["participante_id","etapa_id"]
    },{
      foreignKeyName: "partidos_ganador_fk"
      columns: ["ganador_id","etapa_id"]
isOneToOne: false
      referencedRelation: "participantes_etapa"
      referencedColumns: ["id","etapa_id"]
    },{
      foreignKeyName: "partidos_participante_a_fk"
      columns: ["participante_a_id","etapa_id"]
isOneToOne: false
      referencedRelation: "clasificaciones"
      referencedColumns: ["participante_id","etapa_id"]
    },{
      foreignKeyName: "partidos_participante_a_fk"
      columns: ["participante_a_id","etapa_id"]
isOneToOne: false
      referencedRelation: "participantes_etapa"
      referencedColumns: ["id","etapa_id"]
    },{
      foreignKeyName: "partidos_participante_b_fk"
      columns: ["participante_b_id","etapa_id"]
isOneToOne: false
      referencedRelation: "clasificaciones"
      referencedColumns: ["participante_id","etapa_id"]
    },{
      foreignKeyName: "partidos_participante_b_fk"
      columns: ["participante_b_id","etapa_id"]
isOneToOne: false
      referencedRelation: "participantes_etapa"
      referencedColumns: ["id","etapa_id"]
    },{
      foreignKeyName: "partidos_siguiente_ganador_id_fkey"
      columns: ["siguiente_ganador_id"]
isOneToOne: false
      referencedRelation: "partidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partidos_siguiente_perdedor_id_fkey"
      columns: ["siguiente_perdedor_id"]
isOneToOne: false
      referencedRelation: "partidos"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "actualizado_en": string,"anonimizado_en": string | null,"avatar_ruta": string | null,"creado_en": string,"edad_minima_confirmada_en": string | null,"fecha_nacimiento_publica": string | null,"id": string,"nacionalidad": string | null,"nombre_usuario": string,"servidor_principal": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"anonimizado_en"?: string | null,"avatar_ruta"?: string | null,"creado_en"?: string,"edad_minima_confirmada_en"?: string | null,"fecha_nacimiento_publica"?: string | null,"id": string,"nacionalidad"?: string | null,"nombre_usuario": string,"servidor_principal"?: string | null
                  }
                  Update: {
                    "actualizado_en"?: string,"anonimizado_en"?: string | null,"avatar_ruta"?: string | null,"creado_en"?: string,"edad_minima_confirmada_en"?: string | null,"fecha_nacimiento_publica"?: string | null,"id"?: string,"nacionalidad"?: string | null,"nombre_usuario"?: string,"servidor_principal"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "perfiles_servidor_principal_fkey"
      columns: ["servidor_principal"]
isOneToOne: false
      referencedRelation: "servidores"
      referencedColumns: ["codigo"]
    }
                  ]
                },"perfiles_idiomas": {
                  Row: {
                    "idioma": string,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "idioma": string,"perfil_id": string
                  }
                  Update: {
                    "idioma"?: string,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "perfiles_idiomas_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles_privados": {
                  Row: {
                    "actualizado_en": string,"celular": string | null,"fecha_nacimiento": string | null,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"celular"?: string | null,"fecha_nacimiento"?: string | null,"perfil_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"celular"?: string | null,"fecha_nacimiento"?: string | null,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "perfiles_privados_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: true
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"postulaciones_duo": {
                  Row: {
                    "actualizado_en": string,"anuncio_id": number,"creado_en": string,"estado": string,"id": number,"nota": string | null,"perfil_id": string,"respondida_en": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"anuncio_id": number,"creado_en"?: string,"estado"?: string,"id"?: never,"nota"?: string | null,"perfil_id": string,"respondida_en"?: string | null
                  }
                  Update: {
                    "actualizado_en"?: string,"anuncio_id"?: number,"creado_en"?: string,"estado"?: string,"id"?: never,"nota"?: string | null,"perfil_id"?: string,"respondida_en"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "postulaciones_duo_anuncio_id_fkey"
      columns: ["anuncio_id"]
isOneToOne: false
      referencedRelation: "anuncios_duo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "postulaciones_duo_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"postulaciones_equipos": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"equipo_id": number,"estado": string,"id": number,"nota": string | null,"perfil_id": string,"respondida_en": string | null,"respondida_por": string | null,"rol": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"equipo_id": number,"estado"?: string,"id"?: never,"nota"?: string | null,"perfil_id": string,"respondida_en"?: string | null,"respondida_por"?: string | null,"rol": string
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"equipo_id"?: number,"estado"?: string,"id"?: never,"nota"?: string | null,"perfil_id"?: string,"respondida_en"?: string | null,"respondida_por"?: string | null,"rol"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "postulaciones_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "postulaciones_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "postulaciones_equipos_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "postulaciones_equipos_respondida_por_fkey"
      columns: ["respondida_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"preferencias_mensajes": {
                  Row: {
                    "actualizado_en": string,"mensajes_directos": string,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"mensajes_directos": string,"perfil_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"mensajes_directos"?: string,"perfil_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "preferencias_mensajes_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: true
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"premios_torneo": {
                  Row: {
                    "creado_en": string,"creado_por": string,"id": number,"lugar": number,"porcentaje_pb": number,"torneo_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"creado_por": string,"id"?: never,"lugar": number,"porcentaje_pb": number,"torneo_id": number
                  }
                  Update: {
                    "creado_en"?: string,"creado_por"?: string,"id"?: never,"lugar"?: number,"porcentaje_pb"?: number,"torneo_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "premios_torneo_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "premios_torneo_torneo_id_fkey"
      columns: ["torneo_id"]
isOneToOne: false
      referencedRelation: "torneos"
      referencedColumns: ["id"]
    }
                  ]
                },"rangos": {
                  Row: {
                    "division": string | null,"id": number,"liga": string
                  }
                  ComputedFields: never
                  Insert: {
                    "division"?: string | null,"id": number,"liga": string
                  }
                  Update: {
                    "division"?: string | null,"id"?: number,"liga"?: string
                  }
                  Relationships: [
                    
                  ]
                },"redes_equipos": {
                  Row: {
                    "creado_en": string,"equipo_id": number,"id": number,"red": string,"usuario": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"equipo_id": number,"id"?: never,"red": string,"usuario": string
                  }
                  Update: {
                    "creado_en"?: string,"equipo_id"?: number,"id"?: never,"red"?: string,"usuario"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "redes_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "redes_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    }
                  ]
                },"redes_perfiles": {
                  Row: {
                    "creado_en": string,"id": number,"perfil_id": string,"red": string,"usuario": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"id"?: never,"perfil_id": string,"red": string,"usuario": string
                  }
                  Update: {
                    "creado_en"?: string,"id"?: never,"perfil_id"?: string,"red"?: string,"usuario"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "redes_perfiles_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reportes_partido": {
                  Row: {
                    "captura_ruta": string | null,"creado_en": string,"ganador_id": number,"id": number,"juegos_a": number | null,"juegos_b": number | null,"participante_id": number,"partido_id": number,"por_ausencia": boolean,"reportado_por": string
                  }
                  ComputedFields: never
                  Insert: {
                    "captura_ruta"?: string | null,"creado_en"?: string,"ganador_id": number,"id"?: never,"juegos_a"?: number | null,"juegos_b"?: number | null,"participante_id": number,"partido_id": number,"por_ausencia"?: boolean,"reportado_por": string
                  }
                  Update: {
                    "captura_ruta"?: string | null,"creado_en"?: string,"ganador_id"?: number,"id"?: never,"juegos_a"?: number | null,"juegos_b"?: number | null,"participante_id"?: number,"partido_id"?: number,"por_ausencia"?: boolean,"reportado_por"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reportes_partido_ganador_id_fkey"
      columns: ["ganador_id"]
isOneToOne: false
      referencedRelation: "clasificaciones"
      referencedColumns: ["participante_id"]
    },{
      foreignKeyName: "reportes_partido_ganador_id_fkey"
      columns: ["ganador_id"]
isOneToOne: false
      referencedRelation: "participantes_etapa"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reportes_partido_participante_id_fkey"
      columns: ["participante_id"]
isOneToOne: false
      referencedRelation: "clasificaciones"
      referencedColumns: ["participante_id"]
    },{
      foreignKeyName: "reportes_partido_participante_id_fkey"
      columns: ["participante_id"]
isOneToOne: false
      referencedRelation: "participantes_etapa"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reportes_partido_partido_id_fkey"
      columns: ["partido_id"]
isOneToOne: false
      referencedRelation: "partidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reportes_partido_reportado_por_fkey"
      columns: ["reportado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"resenas_scrims": {
                  Row: {
                    "comentario": string | null,"comentario_oculto_en": string | null,"comentario_oculto_por": string | null,"creado_en": string,"creado_por": string,"equipo_calificado_id": number,"equipo_id": number,"id": number,"puntaje": number,"scrim_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "comentario"?: string | null,"comentario_oculto_en"?: string | null,"comentario_oculto_por"?: string | null,"creado_en"?: string,"creado_por": string,"equipo_calificado_id": number,"equipo_id": number,"id"?: never,"puntaje": number,"scrim_id": number
                  }
                  Update: {
                    "comentario"?: string | null,"comentario_oculto_en"?: string | null,"comentario_oculto_por"?: string | null,"creado_en"?: string,"creado_por"?: string,"equipo_calificado_id"?: number,"equipo_id"?: number,"id"?: never,"puntaje"?: number,"scrim_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "resenas_scrims_comentario_oculto_por_fkey"
      columns: ["comentario_oculto_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_scrims_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_scrims_equipo_calificado_id_fkey"
      columns: ["equipo_calificado_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_scrims_equipo_calificado_id_fkey"
      columns: ["equipo_calificado_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "resenas_scrims_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_scrims_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "resenas_scrims_scrim_id_fkey"
      columns: ["scrim_id"]
isOneToOne: false
      referencedRelation: "scrims"
      referencedColumns: ["id"]
    }
                  ]
                },"scrims": {
                  Row: {
                    "actualizado_en": string,"cancelada_en": string | null,"cancelada_por": string | null,"creado_en": string,"creado_por": string,"equipo_anfitrion_id": number,"equipo_rival_id": number | null,"estado": string,"fin_en": string | null,"formato": string,"id": number,"inicio_en": string,"propuesta_fin_en": string | null,"propuesta_formato": string | null,"propuesta_inicio_en": string | null,"rango_max_id": number | null,"rango_min_id": number | null,"servidor": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"cancelada_en"?: string | null,"cancelada_por"?: string | null,"creado_en"?: string,"creado_por": string,"equipo_anfitrion_id": number,"equipo_rival_id"?: number | null,"estado"?: string,"fin_en"?: string | null,"formato": string,"id"?: never,"inicio_en": string,"propuesta_fin_en"?: string | null,"propuesta_formato"?: string | null,"propuesta_inicio_en"?: string | null,"rango_max_id"?: number | null,"rango_min_id"?: number | null,"servidor"?: string | null
                  }
                  Update: {
                    "actualizado_en"?: string,"cancelada_en"?: string | null,"cancelada_por"?: string | null,"creado_en"?: string,"creado_por"?: string,"equipo_anfitrion_id"?: number,"equipo_rival_id"?: number | null,"estado"?: string,"fin_en"?: string | null,"formato"?: string,"id"?: never,"inicio_en"?: string,"propuesta_fin_en"?: string | null,"propuesta_formato"?: string | null,"propuesta_inicio_en"?: string | null,"rango_max_id"?: number | null,"rango_min_id"?: number | null,"servidor"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "scrims_cancelada_por_fkey"
      columns: ["cancelada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scrims_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scrims_equipo_anfitrion_id_fkey"
      columns: ["equipo_anfitrion_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scrims_equipo_anfitrion_id_fkey"
      columns: ["equipo_anfitrion_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "scrims_equipo_rival_id_fkey"
      columns: ["equipo_rival_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scrims_equipo_rival_id_fkey"
      columns: ["equipo_rival_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "scrims_rango_max_id_fkey"
      columns: ["rango_max_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scrims_rango_min_id_fkey"
      columns: ["rango_min_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scrims_servidor_fk"
      columns: ["servidor"]
isOneToOne: false
      referencedRelation: "servidores"
      referencedColumns: ["codigo"]
    }
                  ]
                },"scrims_servidores": {
                  Row: {
                    "scrim_id": number,"servidor": string
                  }
                  ComputedFields: never
                  Insert: {
                    "scrim_id": number,"servidor": string
                  }
                  Update: {
                    "scrim_id"?: number,"servidor"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "scrims_servidores_scrim_id_fkey"
      columns: ["scrim_id"]
isOneToOne: false
      referencedRelation: "scrims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scrims_servidores_servidor_fkey"
      columns: ["servidor"]
isOneToOne: false
      referencedRelation: "servidores"
      referencedColumns: ["codigo"]
    }
                  ]
                },"servidores": {
                  Row: {
                    "codigo": string,"nombre": string,"orden": number
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo": string,"nombre": string,"orden": number
                  }
                  Update: {
                    "codigo"?: string,"nombre"?: string,"orden"?: number
                  }
                  Relationships: [
                    
                  ]
                },"tickets_soporte": {
                  Row: {
                    "actualizado_en": string,"asunto": string,"cerrado_en": string | null,"cerrado_por": string | null,"creado_en": string,"equipo_reportado_id": number | null,"estado": string,"id": number,"jugador_reportado_id": string | null,"perfil_id": string,"reporta_hasta_mensaje_id": number | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"asunto": string,"cerrado_en"?: string | null,"cerrado_por"?: string | null,"creado_en"?: string,"equipo_reportado_id"?: number | null,"estado"?: string,"id"?: never,"jugador_reportado_id"?: string | null,"perfil_id": string,"reporta_hasta_mensaje_id"?: number | null,"tipo": string
                  }
                  Update: {
                    "actualizado_en"?: string,"asunto"?: string,"cerrado_en"?: string | null,"cerrado_por"?: string | null,"creado_en"?: string,"equipo_reportado_id"?: number | null,"estado"?: string,"id"?: never,"jugador_reportado_id"?: string | null,"perfil_id"?: string,"reporta_hasta_mensaje_id"?: number | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_soporte_cerrado_por_fkey"
      columns: ["cerrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_soporte_equipo_reportado_id_fkey"
      columns: ["equipo_reportado_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_soporte_equipo_reportado_id_fkey"
      columns: ["equipo_reportado_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "tickets_soporte_jugador_reportado_id_fkey"
      columns: ["jugador_reportado_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_soporte_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_soporte_reporta_hasta_mensaje_id_fkey"
      columns: ["reporta_hasta_mensaje_id"]
isOneToOne: false
      referencedRelation: "mensajes"
      referencedColumns: ["id"]
    }
                  ]
                },"torneos": {
                  Row: {
                    "actualizado_en": string,"bolsa_fija_centavos": number | null,"bolsa_variable_pb": number | null,"clasifican_por_grupo": number | null,"creado_en": string,"creado_por": string,"cuota_centavos": number,"cupo_equipos": number,"descripcion": string | null,"equipos_por_grupo": number | null,"estado": string,"fin_en": string | null,"formato": string,"id": number,"inicio_en": string,"inscripcion_abre_en": string,"inscripcion_cierra_en": string,"minimo_equipos": number,"moneda": string,"nombre": string,"portada_ruta": string | null,"publicado_en": string | null,"rango_max_id": number | null,"rango_min_id": number | null,"region": string,"slug": string,"tipo_bolsa": string,"tipo_horario": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"bolsa_fija_centavos"?: number | null,"bolsa_variable_pb"?: number | null,"clasifican_por_grupo"?: number | null,"creado_en"?: string,"creado_por": string,"cuota_centavos": number,"cupo_equipos": number,"descripcion"?: string | null,"equipos_por_grupo"?: number | null,"estado"?: string,"fin_en"?: string | null,"formato": string,"id"?: never,"inicio_en": string,"inscripcion_abre_en": string,"inscripcion_cierra_en": string,"minimo_equipos": number,"moneda"?: string,"nombre": string,"portada_ruta"?: string | null,"publicado_en"?: string | null,"rango_max_id"?: number | null,"rango_min_id"?: number | null,"region"?: string,"slug": string,"tipo_bolsa": string,"tipo_horario": string
                  }
                  Update: {
                    "actualizado_en"?: string,"bolsa_fija_centavos"?: number | null,"bolsa_variable_pb"?: number | null,"clasifican_por_grupo"?: number | null,"creado_en"?: string,"creado_por"?: string,"cuota_centavos"?: number,"cupo_equipos"?: number,"descripcion"?: string | null,"equipos_por_grupo"?: number | null,"estado"?: string,"fin_en"?: string | null,"formato"?: string,"id"?: never,"inicio_en"?: string,"inscripcion_abre_en"?: string,"inscripcion_cierra_en"?: string,"minimo_equipos"?: number,"moneda"?: string,"nombre"?: string,"portada_ruta"?: string | null,"publicado_en"?: string | null,"rango_max_id"?: number | null,"rango_min_id"?: number | null,"region"?: string,"slug"?: string,"tipo_bolsa"?: string,"tipo_horario"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "torneos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "torneos_rango_max_id_fkey"
      columns: ["rango_max_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "torneos_rango_min_id_fkey"
      columns: ["rango_min_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "torneos_region_fk"
      columns: ["region"]
isOneToOne: false
      referencedRelation: "servidores"
      referencedColumns: ["codigo"]
    }
                  ]
                }
          }
          Views: {
            "calificaciones_equipos": {
                  Row: {
                    "equipo_id": number,"promedio": number | null,"resenas": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "resenas_scrims_equipo_calificado_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_scrims_equipo_calificado_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    }
                  ]
                },"clasificaciones": {
                  Row: {
                    "buchholz": number | null,"etapa_id": number,"ganados": number | null,"grupo": number | null,"juegos_contra": number | null,"juegos_favor": number | null,"jugados": number | null,"participante_id": number,"perdidos": number | null,"posicion": number | null,"puntos": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"contratos_con_torneos": {
                  Row: {
                    "antes_de_tiempo": boolean | null,"creado_en": string,"creado_por": string,"equipo_id": number,"id": number,"inicia_en": string,"invitacion_id": number,"motivo_salida": string | null,"perfil_id": string,"salida_en": string | null,"termina_el": string | null,"torneos": number | null,"torneos_jugados": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "antes_de_tiempo"?: boolean | null,"creado_en"?: string | null,"creado_por"?: string | null,"equipo_id"?: number | null,"id"?: number | null,"inicia_en"?: string | null,"invitacion_id"?: number | null,"motivo_salida"?: string | null,"perfil_id"?: string | null,"salida_en"?: string | null,"termina_el"?: string | null,"torneos"?: number | null,"torneos_jugados"?: never
                         }
                        Update: {
                           "antes_de_tiempo"?: boolean | null,"creado_en"?: string | null,"creado_por"?: string | null,"equipo_id"?: number | null,"id"?: number | null,"inicia_en"?: string | null,"invitacion_id"?: number | null,"motivo_salida"?: string | null,"perfil_id"?: string | null,"salida_en"?: string | null,"termina_el"?: string | null,"torneos"?: number | null,"torneos_jugados"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "contratos_equipos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contratos_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contratos_equipos_equipo_id_fkey"
      columns: ["equipo_id"]
isOneToOne: false
      referencedRelation: "estadisticas_equipos"
      referencedColumns: ["equipo_id"]
    },{
      foreignKeyName: "contratos_equipos_invitacion_id_fkey"
      columns: ["invitacion_id"]
isOneToOne: true
      referencedRelation: "invitaciones_equipos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contratos_equipos_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"estadisticas_equipos": {
                  Row: {
                    "campeonatos": number | null,"disuelto_en": string | null,"equipo_id": number,"ganadas": number | null,"jugadas": number | null,"logo_ruta": string | null,"nombre": string,"perdidas": number | null,"podios": number | null,"porcentaje_victorias": number | null,"slug": string,"subcampeonatos": number | null,"terceros": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"ladder_soloq": {
                  Row: {
                    "avatar_ruta": string | null,"cuenta_id": number,"derrotas": number | null,"division": string | null,"etiqueta": string,"liga": string,"nacionalidad": string | null,"nombre_juego": string,"nombre_usuario": string,"posicion": number | null,"puntos_liga": number | null,"rango_actualizado_en": string | null,"rango_id": number | null,"region": string,"victorias": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "cuentas_riot_rango_id_fkey"
      columns: ["rango_id"]
isOneToOne: false
      referencedRelation: "rangos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cuentas_riot_region_fk"
      columns: ["region"]
isOneToOne: false
      referencedRelation: "servidores"
      referencedColumns: ["codigo"]
    }
                  ]
                }
          }
          Functions: {
            "abrir_conversacion_directa":
{ Args: { "p_nombre_usuario": string }; Returns: number
                           },
"abrir_conversacion_equipo":
{ Args: { "p_equipo_id": number }; Returns: number
                           },
"abrir_conversacion_scrim":
{ Args: { "p_scrim_id": number }; Returns: number
                           },
"abrir_ticket":
{ Args: { "p_asunto": string,"p_equipo_reportado"?: string,"p_jugador_reportado"?: string,"p_texto": string,"p_tipo": string }; Returns: number
                           },
"aceptar_scrim":
{ Args: { "p_equipo_id": number,"p_fin_en"?: string,"p_formato"?: string,"p_inicio_en"?: string,"p_scrim_id": number,"p_servidor"?: string }; Returns: undefined
                           },
"actualizar_avatar":
{ Args: { "p_ruta"?: string }; Returns: undefined
                           },
"actualizar_datos_equipo":
{ Args: { "p_enfoque": string,"p_equipo_id": number,"p_redes": Json,"p_servidores"?: (string)[],"p_tag": string }; Returns: undefined
                           },
"actualizar_datos_perfil":
{ Args: { "p_celular"?: string,"p_fecha_nacimiento"?: string,"p_idiomas"?: (string)[],"p_mostrar_nacimiento"?: boolean,"p_nacionalidad"?: string,"p_servidor"?: string }; Returns: undefined
                           },
"actualizar_logo_equipo":
{ Args: { "p_equipo_id": number,"p_logo_ruta"?: string }; Returns: undefined
                           },
"actualizar_portada_torneo":
{ Args: { "p_ruta"?: string,"p_torneo_id": number }; Returns: undefined
                           },
"actualizar_rango_riot":
{ Args: { "p_cuenta_id": number,"p_derrotas"?: number,"p_partidas"?: Json,"p_puntos"?: number,"p_rango_id"?: number,"p_victorias"?: number }; Returns: undefined
                           },
"anonimizar_perfil":
{ Args: { "p_perfil_id": string }; Returns: undefined
                           },
"anular_premio":
{ Args: { "p_motivo": string,"p_pago_id": number }; Returns: undefined
                           },
"apartar_actualizacion_rango":
{ Args: { "p_cuenta_id": number,"p_perfil_id": string }; Returns: {
              "pedido_en": string,"puuid": string,"region": string
            }[]
                           },
"apelar_partido":
{ Args: { "p_descripcion": string,"p_partido_id": number,"p_tipo": string }; Returns: number
                           },
"asignar_cargo":
{ Args: { "p_cargo"?: string,"p_equipo_id": number,"p_perfil_id": string }; Returns: undefined
                           },
"bloquear_jugador":
{ Args: { "p_nombre_usuario": string }; Returns: undefined
                           },
"borrar_disponibilidad":
{ Args: { "p_bloque_id": number }; Returns: undefined
                           },
"borrar_evento_equipo":
{ Args: { "p_evento_id": number }; Returns: undefined
                           },
"calificar_scrim":
{ Args: { "p_comentario"?: string,"p_equipo_id": number,"p_puntaje": number,"p_scrim_id": number }; Returns: undefined
                           },
"cambiar_nombre_equipo":
{ Args: { "p_equipo_id": number,"p_nombre": string }; Returns: undefined
                           },
"cambiar_rol_jugador":
{ Args: { "p_equipo_id": number,"p_perfil_id": string,"p_rol_juego"?: string,"p_tipo": string }; Returns: undefined
                           },
"cancelar_inscripcion":
{ Args: { "p_inscripcion_id": number,"p_motivo": string }; Returns: undefined
                           },
"cancelar_invitacion":
{ Args: { "p_invitacion_id": number }; Returns: undefined
                           },
"cancelar_scrim":
{ Args: { "p_motivo"?: string,"p_scrim_id": number }; Returns: undefined
                           },
"cancelar_torneo":
{ Args: { "p_motivo": string,"p_torneo_id": number }; Returns: undefined
                           },
"celular_de_perfil":
{ Args: { "p_perfil_id": string }; Returns: string
                           },
"cerrar_etapa":
{ Args: { "p_datos": Json,"p_etapa_id": number }; Returns: undefined
                           },
"cerrar_ticket":
{ Args: { "p_ticket_id": number }; Returns: undefined
                           },
"checkin_abre_en":
{ Args: { "p": Omit<Database["public"]['Tables']["partidos"]['Row'], Database["public"]['Tables']["partidos"]['ComputedFields']> }; Returns: string
                           },
"checkin_cierra_en":
{ Args: { "p": Omit<Database["public"]['Tables']["partidos"]['Row'], Database["public"]['Tables']["partidos"]['ComputedFields']> }; Returns: string
                           },
"contacto_duo":
{ Args: { "p_postulacion_id": number }; Returns: {
              "discord_id": string,"discord_usuario": string,"nombre_usuario": string,"riot_id": string
            }[]
                           },
"contacto_scrim":
{ Args: { "p_scrim_id": number }; Returns: {
              "discord_id": string,"discord_usuario": string,"nombre_usuario": string
            }[]
                           },
"contar_conversaciones_sin_leer":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"conversacion_reportada":
{ Args: { "p_ticket_id": number }; Returns: {
              "autor": string,"creado_en": string,"texto": string
            }[]
                           },
"corregir_partido":
{ Args: { "p_ganador_id": number,"p_juegos_a"?: number,"p_juegos_b"?: number,"p_motivo": string,"p_partido_id": number,"p_por_ausencia"?: boolean }; Returns: undefined
                           },
"correo_de_perfil":
{ Args: { "p_perfil_id": string }; Returns: string
                           },
"crear_enlace_invitacion":
{ Args: { "p_dias"?: number,"p_equipo_id": number }; Returns: string
                           },
"crear_equipo":
{ Args: { "p_nombre": string,"p_rol_juego"?: string,"p_slug": string,"p_tipo": string }; Returns: number
                           },
"crear_evento_equipo":
{ Args: { "p_equipo_id": number,"p_fin_en": string,"p_inicio_en": string,"p_nota"?: string,"p_titulo": string }; Returns: number
                           },
"crear_torneo":
{ Args: { "p_datos": Json,"p_slug": string }; Returns: number
                           },
"desactivar_enlace_invitacion":
{ Args: { "p_equipo_id": number }; Returns: undefined
                           },
"desbloquear_jugador":
{ Args: { "p_nombre_usuario": string }; Returns: undefined
                           },
"desempatar_etapa":
{ Args: { "p_etapa_id": number,"p_motivo": string,"p_participantes": (number)[] }; Returns: undefined
                           },
"desvincular_cuenta_riot":
{ Args: { "p_cuenta_id": number }; Returns: undefined
                           },
"devolver_actualizacion_rango":
{ Args: { "p_cuenta_id": number,"p_pedido_en": string }; Returns: undefined
                           },
"disolver_equipo":
{ Args: { "p_equipo_id": number }; Returns: undefined
                           },
"editar_evento_equipo":
{ Args: { "p_evento_id": number,"p_fin_en": string,"p_inicio_en": string,"p_nota"?: string,"p_titulo": string }; Returns: undefined
                           },
"editar_torneo":
{ Args: { "p_datos": Json,"p_torneo_id": number }; Returns: undefined
                           },
"enviar_mensaje":
{ Args: { "p_conversacion_id": number,"p_texto": string }; Returns: number
                           },
"es_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"fallar_verificacion_riot":
{ Args: { "p_perfil_id": string,"p_puuid": string }; Returns: undefined
                           },
"finalizar_torneo":
{ Args: { "p_torneo_id": number }; Returns: undefined
                           },
"generar_ronda":
{ Args: { "p_datos": Json,"p_etapa_id": number }; Returns: undefined
                           },
"guardar_redes_perfil":
{ Args: { "p_redes": Json }; Returns: undefined
                           },
"hacer_checkin":
{ Args: { "p_partido_id": number }; Returns: undefined
                           },
"hora_del_partido":
{ Args: { "p": Omit<Database["public"]['Tables']["partidos"]['Row'], Database["public"]['Tables']["partidos"]['ComputedFields']> }; Returns: string
                           },
"iniciar_torneo":
{ Args: { "p_datos": Json,"p_torneo_id": number }; Returns: undefined
                           },
"iniciar_verificacion_riot":
{ Args: { "p_etiqueta": string,"p_icono_actual": number,"p_nombre_juego": string,"p_perfil_id": string,"p_puuid": string,"p_region": string }; Returns: undefined
                           },
"inscribir_equipo":
{ Args: { "p_equipo_id": number,"p_torneo_id": number }; Returns: number
                           },
"invitar_jugador":
{ Args: { "p_contrato_hasta"?: string,"p_contrato_torneos"?: number,"p_equipo_id": number,"p_nota"?: string,"p_perfil_id": string,"p_rol_juego"?: string,"p_tipo": string }; Returns: number
                           },
"leer_verificacion_riot":
{ Args: { "p_perfil_id": string }; Returns: {
              "comprobaciones": number,"espera_s": number,"etiqueta": string,"fallida": boolean,"icono_id": number,"nombre_juego": string,"siguiente_en": string
            }[]
                           },
"liberar_jugador":
{ Args: { "p_inscripcion_id": number,"p_jugador_id": string,"p_motivo": string }; Returns: undefined
                           },
"marcar_conversacion_leida":
{ Args: { "p_conversacion_id": number }; Returns: undefined
                           },
"marcar_disponibilidad":
{ Args: { "p_estado": string,"p_fin_en": string,"p_inicio_en": string,"p_nota"?: string }; Returns: number
                           },
"marcar_notificacion_leida":
{ Args: { "p_notificacion_id": number }; Returns: undefined
                           },
"marcar_notificaciones_leidas":
{ Args: { "p_hasta_id": number }; Returns: undefined
                           },
"marcar_premio_pagado":
{ Args: { "p_comprobante_ruta": string,"p_pago_id": number }; Returns: undefined
                           },
"nombrar_capitan":
{ Args: { "p_equipo_id": number,"p_perfil_id"?: string }; Returns: undefined
                           },
"ocultar_comentario_resena":
{ Args: { "p_motivo": string,"p_resena_id": number }; Returns: undefined
                           },
"postular_duo":
{ Args: { "p_anuncio_id": number,"p_nota"?: string }; Returns: number
                           },
"postularme_equipo":
{ Args: { "p_equipo_id": number,"p_nota"?: string,"p_rol": string }; Returns: number
                           },
"programar_partido":
{ Args: { "p_partido_id": number,"p_programado_en"?: string }; Returns: undefined
                           },
"publicar_anuncio_duo":
{ Args: { "p_cuenta_riot_id": number,"p_microfono": boolean,"p_nota"?: string,"p_rol": string,"p_roles_buscados": (string)[] }; Returns: number
                           },
"publicar_anuncio_equipo":
{ Args: { "p_descripcion": string,"p_equipo_id": number,"p_idiomas"?: (string)[],"p_rango_max_id"?: number,"p_rango_min_id"?: number,"p_roles": (string)[],"p_servidores": (string)[] }; Returns: undefined
                           },
"publicar_ficha":
{ Args: { "p_disponibilidad": (string)[],"p_nota"?: string,"p_roles": (string)[],"p_servidores": (string)[] }; Returns: undefined
                           },
"publicar_scrim":
{ Args: { "p_equipo_id": number,"p_fin_en"?: string,"p_formato": string,"p_inicio_en": string,"p_rango_max_id"?: number,"p_rango_min_id"?: number,"p_servidores"?: (string)[] }; Returns: number
                           },
"publicar_torneo":
{ Args: { "p_torneo_id": number }; Returns: undefined
                           },
"quitar_foto_perfil":
{ Args: { "p_motivo": string,"p_perfil_id": string }; Returns: string
                           },
"quitar_logo_equipo":
{ Args: { "p_equipo_id": number,"p_motivo": string }; Returns: undefined
                           },
"registrar_comprobacion_riot":
{ Args: { "p_perfil_id": string }; Returns: {
              "etiqueta": string,"icono_id": number,"nombre_juego": string,"puuid": string,"region": string
            }[]
                           },
"registrar_intento_riot":
{ Args: { "p_perfil_id": string }; Returns: undefined
                           },
"reportar_antes_de":
{ Args: { "p": Omit<Database["public"]['Tables']["partidos"]['Row'], Database["public"]['Tables']["partidos"]['ComputedFields']> }; Returns: string
                           },
"reportar_conversacion":
{ Args: { "p_conversacion_id": number,"p_texto": string }; Returns: number
                           },
"reportar_resultado":
{ Args: { "p_captura_ruta"?: string,"p_ganador_id": number,"p_juegos_a"?: number,"p_juegos_b"?: number,"p_partido_id": number,"p_por_ausencia"?: boolean }; Returns: undefined
                           },
"resolver_apelacion":
{ Args: { "p_aceptar": boolean,"p_apelacion_id": number,"p_respuesta": string }; Returns: undefined
                           },
"resolver_partido":
{ Args: { "p_ganador_id": number,"p_juegos_a"?: number,"p_juegos_b"?: number,"p_motivo": string,"p_partido_id": number,"p_por_ausencia"?: boolean }; Returns: undefined
                           },
"responder_invitacion":
{ Args: { "p_aceptar": boolean,"p_invitacion_id": number }; Returns: undefined
                           },
"responder_postulacion_duo":
{ Args: { "p_aceptar": boolean,"p_postulacion_id": number }; Returns: undefined
                           },
"responder_postulacion_equipo":
{ Args: { "p_aceptar": boolean,"p_postulacion_id": number,"p_rol_juego"?: string,"p_tipo"?: string }; Returns: undefined
                           },
"responder_scrim":
{ Args: { "p_aceptar": boolean,"p_scrim_id": number }; Returns: undefined
                           },
"responder_ticket":
{ Args: { "p_texto": string,"p_ticket_id": number }; Returns: undefined
                           },
"retirar_anuncio_duo":
{ Args: { "p_anuncio_id": number }; Returns: undefined
                           },
"retirar_anuncio_equipo":
{ Args: { "p_equipo_id": number }; Returns: undefined
                           },
"retirar_ficha":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"retirar_jugador":
{ Args: { "p_equipo_id": number,"p_perfil_id": string }; Returns: undefined
                           },
"retirar_postulacion_duo":
{ Args: { "p_postulacion_id": number }; Returns: undefined
                           },
"retirar_postulacion_equipo":
{ Args: { "p_postulacion_id": number }; Returns: undefined
                           },
"revisar_inscripcion":
{ Args: { "p_equipo_id": number,"p_torneo_id": number }; Returns: {
              "jugador_id": string,"nombre_usuario": string,"problema": string,"rango_actualizado_en": string,"rango_id": number,"rol_juego": string,"tipo": string
            }[]
                           },
"salir_equipo":
{ Args: { "p_equipo_id": number }; Returns: undefined
                           },
"transferir_propiedad":
{ Args: { "p_equipo_id": number,"p_perfil_id": string }; Returns: undefined
                           },
"unirse_con_enlace":
{ Args: { "p_codigo": string }; Returns: string
                           },
"ver_enlace_invitacion":
{ Args: { "p_codigo": string }; Returns: {
              "equipo_id": number,"logo_ruta": string,"nombre": string,"slug": string,"ya_es_miembro": boolean
            }[]
                           },
"verificar_premio":
{ Args: { "p_pago_id": number }; Returns: undefined
                           },
"vincular_cuenta_riot":
{ Args: { "p_etiqueta": string,"p_metodo": string,"p_nombre_juego": string,"p_perfil_id": string,"p_puuid": string,"p_rango_id"?: number,"p_region": string }; Returns: number
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
