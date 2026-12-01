"""Configuration sensor for the Klimadisplay frontend card."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.components.sensor import SensorEntity
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    CONF_RECONNECT_DELAY,
    CONF_RELOAD_INTEGRATION,
    DEFAULT_RECONNECT_DELAY,
    DOMAIN,
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Create the entity that publishes the selected entity IDs to the card."""
    async_add_entities([KlimadisplayConfigurationSensor(entry)])


class KlimadisplayConfigurationSensor(SensorEntity):
    """Expose configuration as attributes for the Lovelace card."""

    _attr_has_entity_name = True
    _attr_name = "Konfiguration"
    _attr_icon = "mdi:thermometer-auto"
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_should_poll = False

    def __init__(self, entry: ConfigEntry) -> None:
        """Initialize the configuration entity."""
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_configuration"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name="Klimadisplay",
            manufacturer="Klimadisplay Custom Integration",
            model="Temperatur- und Wetteranzeige",
        )

    @property
    def native_value(self) -> str:
        """Return a simple healthy status."""
        return "Bereit"

    @property
    def extra_state_attributes(self) -> dict[str, object]:
        """Return entity selections for the frontend card."""
        options = self._entry.options
        entity_keys = {
            "indoor_temperature",
            "outdoor_temperature",
            "co2",
            "weather",
            "rain",
            "wind",
            "cloud_coverage",
            "moon_phase",
            "sun",
        }
        return {
            "klimadisplay_config": True,
            "entities": {
                key: value for key, value in options.items()
                if key in entity_keys and value
            },
            "reconnect_delay": options.get(
                CONF_RECONNECT_DELAY, DEFAULT_RECONNECT_DELAY
            ),
            "reload_integration": options.get(CONF_RELOAD_INTEGRATION, False),
            "config_entry_id": self._entry.entry_id,
        }
