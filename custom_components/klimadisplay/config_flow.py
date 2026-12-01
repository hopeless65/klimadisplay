"""Config flow for Klimadisplay."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import (
    CONF_CLOUD_COVERAGE,
    CONF_CO2,
    CONF_INDOOR_TEMPERATURE,
    CONF_MOON_PHASE,
    CONF_OUTDOOR_TEMPERATURE,
    CONF_RAIN,
    CONF_RECONNECT_DELAY,
    CONF_RELOAD_INTEGRATION,
    DEFAULT_RECONNECT_DELAY,
    CONF_SUN,
    CONF_WEATHER,
    CONF_WIND,
    DEFAULT_ENTITIES,
    DOMAIN,
)


def _entity(domain: str | None = "sensor") -> selector.EntitySelector:
    """Return an entity selector, optionally limited to a domain."""
    if domain is None:
        return selector.EntitySelector()
    return selector.EntitySelector(selector.EntitySelectorConfig(domain=domain))


def _schema(defaults: dict[str, Any] | None = None) -> vol.Schema:
    """Build the entity selection form."""
    defaults = defaults or {}
    fields: dict[Any, Any] = {}
    definitions = (
        (CONF_INDOOR_TEMPERATURE, True, "sensor"),
        (CONF_OUTDOOR_TEMPERATURE, True, "sensor"),
        (CONF_CO2, False, "sensor"),
        (CONF_WEATHER, False, None),
        (CONF_RAIN, False, "sensor"),
        (CONF_WIND, False, "sensor"),
        (CONF_CLOUD_COVERAGE, False, "sensor"),
        (CONF_MOON_PHASE, False, "sensor"),
        (CONF_SUN, False, "sun"),
    )
    for key, required, domain in definitions:
        marker = vol.Required if required else vol.Optional
        if key in defaults and defaults[key]:
            field = marker(key, default=defaults[key])
        else:
            field = marker(key)
        fields[field] = _entity(domain)

    fields[vol.Optional(CONF_RECONNECT_DELAY, default=DEFAULT_RECONNECT_DELAY)] = (
        selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=15,
                max=1800,
                step=15,
                mode=selector.NumberSelectorMode.BOX,
                unit_of_measurement="Sekunden",
            )
        )
    )
    fields[vol.Optional(CONF_RELOAD_INTEGRATION, default=False)] = (
        selector.BooleanSelector()
    )
    return vol.Schema(fields)


class KlimadisplayConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle initial setup."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> config_entries.ConfigFlowResult:
        """Create the integration after selecting entities."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        if user_input is not None:
            return self.async_create_entry(title="Klimadisplay", data={}, options=user_input)

        return self.async_show_form(
            step_id="user",
            data_schema=_schema(DEFAULT_ENTITIES),
        )

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: config_entries.ConfigEntry,
    ) -> KlimadisplayOptionsFlow:
        """Return the options flow to change entity selections."""
        return KlimadisplayOptionsFlow()


class KlimadisplayOptionsFlow(config_entries.OptionsFlow):
    """Allow the selected entities to be changed at any time."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> config_entries.ConfigFlowResult:
        """Update the saved entity selection."""
        if user_input is not None:
            return self.async_create_entry(title="", data=user_input)

        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(
                _schema(), self.config_entry.options
            ),
        )
