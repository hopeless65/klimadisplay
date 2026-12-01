"""Constants for the Klimadisplay integration."""

from typing import Final

from homeassistant.const import Platform

DOMAIN: Final = "klimadisplay"
PLATFORMS: Final = [Platform.SENSOR]
URL_BASE: Final = "/klimadisplay"
CARD_FILENAME: Final = "klimadisplay-card.js"
VERSION: Final = "1.1.0"

CONF_INDOOR_TEMPERATURE: Final = "indoor_temperature"
CONF_OUTDOOR_TEMPERATURE: Final = "outdoor_temperature"
CONF_CO2: Final = "co2"
CONF_WEATHER: Final = "weather"
CONF_RAIN: Final = "rain"
CONF_WIND: Final = "wind"
CONF_CLOUD_COVERAGE: Final = "cloud_coverage"
CONF_MOON_PHASE: Final = "moon_phase"
CONF_SUN: Final = "sun"

# Keine persönlichen Entity-IDs voreinstellen. Jede Installation wählt ihre
# eigenen Sensoren über den Home-Assistant-Konfigurationsdialog aus.
DEFAULT_ENTITIES: Final = {}

CONF_RECONNECT_DELAY: Final = "reconnect_delay"
CONF_RELOAD_INTEGRATION: Final = "reload_integration"
DEFAULT_RECONNECT_DELAY: Final = 60
