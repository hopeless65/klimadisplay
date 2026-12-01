"""Klimadisplay integration."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady

from .const import DOMAIN, PLATFORMS, URL_BASE

_LOGGER = logging.getLogger(__name__)
FRONTEND_DIR = Path(__file__).parent / "frontend"


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Register the card JavaScript as a static Home Assistant resource."""
    try:
        await hass.http.async_register_static_paths(
            [StaticPathConfig(URL_BASE, FRONTEND_DIR, cache_headers=False)]
        )
    except RuntimeError as err:
        # A duplicate path can occur after a reload; it is already available.
        _LOGGER.debug("Klimadisplay static path was already registered: %s", err)
    except Exception as err:  # noqa: BLE001 - surface setup failure clearly
        raise ConfigEntryNotReady(f"Could not register Klimadisplay frontend: {err}") from err
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up a configured Klimadisplay instance."""
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(async_reload_entry))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload the Klimadisplay platform."""
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def async_reload_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload after entity selections have changed."""
    await hass.config_entries.async_reload(entry.entry_id)
