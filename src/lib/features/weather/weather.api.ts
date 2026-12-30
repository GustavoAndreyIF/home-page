import {
	Cloud,
	CloudDrizzle,
	CloudFog,
	CloudLightning,
	CloudRain,
	CloudSun,
	Moon,
	Sun
} from '@lucide/svelte';
import type {
	CurrentWeather,
	DailyForecastItem,
	SavedLocation,
	WeatherData,
	WeatherDescription,
	WeatherSnapshot
} from './weather.types';

const CACHE_KEY = 'weather-snapshot-v1';
const CACHE_TTL_MS = 20 * 60 * 1000;
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

export const DEFAULT_LOCATION: SavedLocation = {
	name: 'Parnamirim',
	region: 'RN',
	latitude: -5.9156,
	longitude: -35.2631,
	source: 'default'
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredNumber(value: unknown, label: string): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw new Error(`Invalid weather service response: ${label}.`);
	}

	return value;
}

function optionalNumber(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isOptionalNumber(value: unknown): value is number | null {
	return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function requiredArray(value: unknown, label: string): unknown[] {
	if (!Array.isArray(value)) {
		throw new Error(`Invalid weather service response: ${label}.`);
	}

	return value;
}

function isWeatherSnapshot(value: unknown): value is WeatherSnapshot {
	if (!isRecord(value) || !isRecord(value.location) || !isRecord(value.current)) return false;
	if (
		typeof value.location.name !== 'string' ||
		typeof value.location.region !== 'string' ||
		typeof value.location.latitude !== 'number' ||
		!Number.isFinite(value.location.latitude) ||
		typeof value.location.longitude !== 'number' ||
		!Number.isFinite(value.location.longitude) ||
		(value.location.source !== 'default' && value.location.source !== 'geolocation') ||
		typeof value.fetchedAt !== 'string' ||
		!Number.isFinite(Date.parse(value.fetchedAt))
	) {
		return false;
	}

	const current = value.current;
	if (
		typeof current.temperatureC !== 'number' ||
		typeof current.apparentTemperatureC !== 'number' ||
		typeof current.humidity !== 'number' ||
		typeof current.weatherCode !== 'number' ||
		typeof current.isDay !== 'boolean' ||
		!isOptionalNumber(current.uvIndex) ||
		!isOptionalNumber(current.visibilityKm) ||
		!isOptionalNumber(current.windSpeedKmh)
	) {
		return false;
	}

	return (
		Array.isArray(value.daily) &&
		value.daily.every(
			(item) =>
				isRecord(item) &&
				typeof item.date === 'string' &&
				typeof item.weatherCode === 'number' &&
				typeof item.tempMaxC === 'number' &&
				typeof item.tempMinC === 'number' &&
				isOptionalNumber(item.precipitationProbabilityMax)
		)
	);
}

export async function fetchWeather(
	latitude: number,
	longitude: number,
	signal?: AbortSignal
): Promise<WeatherData> {
	if (
		!Number.isFinite(latitude) ||
		!Number.isFinite(longitude) ||
		latitude < -90 ||
		latitude > 90 ||
		longitude < -180 ||
		longitude > 180
	) {
		throw new Error('Invalid coordinates provided.');
	}

	const url = new URL(FORECAST_URL);
	url.searchParams.set('latitude', String(latitude));
	url.searchParams.set('longitude', String(longitude));
	url.searchParams.set('timezone', 'auto');
	url.searchParams.set('forecast_days', '7');
	url.searchParams.set(
		'current',
		'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,uv_index,visibility,wind_speed_10m'
	);
	url.searchParams.set(
		'daily',
		'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
	);
	url.searchParams.set('wind_speed_unit', 'kmh');

	const response = await fetch(url, { signal });
	if (!response.ok) {
		throw new Error(`Unable to load weather data (HTTP ${response.status}).`);
	}

	const payload: unknown = await response.json();
	if (!isRecord(payload) || !isRecord(payload.current) || !isRecord(payload.daily)) {
		throw new Error('Invalid weather service response.');
	}

	const currentData = payload.current;
	const visibilityMeters = optionalNumber(currentData.visibility);
	const current: CurrentWeather = {
		temperatureC: requiredNumber(currentData.temperature_2m, 'current temperature'),
		apparentTemperatureC: requiredNumber(currentData.apparent_temperature, 'apparent temperature'),
		humidity: requiredNumber(currentData.relative_humidity_2m, 'humidity'),
		weatherCode: requiredNumber(currentData.weather_code, 'weather code'),
		isDay: requiredNumber(currentData.is_day, 'time of day') === 1,
		uvIndex: optionalNumber(currentData.uv_index),
		visibilityKm:
			visibilityMeters !== null && visibilityMeters >= 0 ? visibilityMeters / 1000 : null,
		windSpeedKmh: optionalNumber(currentData.wind_speed_10m)
	};

	const dailyData = payload.daily;
	const dates = requiredArray(dailyData.time, 'forecast dates');
	const weatherCodes = requiredArray(dailyData.weather_code, 'forecast codes');
	const maximums = requiredArray(dailyData.temperature_2m_max, 'forecast highs');
	const minimums = requiredArray(dailyData.temperature_2m_min, 'forecast lows');
	const precipitation = requiredArray(
		dailyData.precipitation_probability_max,
		'precipitation probabilities'
	);

	if (
		dates.length !== 7 ||
		weatherCodes.length < dates.length ||
		maximums.length < dates.length ||
		minimums.length < dates.length ||
		precipitation.length < dates.length
	) {
		throw new Error('The received forecast is incomplete.');
	}

	const daily: DailyForecastItem[] = dates.map((date, index) => {
		if (typeof date !== 'string') {
			throw new Error('Invalid weather service response: forecast date.');
		}

		return {
			date,
			weatherCode: requiredNumber(weatherCodes[index], 'forecast code'),
			tempMaxC: requiredNumber(maximums[index], 'maximum temperature'),
			tempMinC: requiredNumber(minimums[index], 'minimum temperature'),
			precipitationProbabilityMax: optionalNumber(precipitation[index])
		};
	});

	return {
		fetchedAt: new Date().toISOString(),
		current,
		daily
	};
}

export function getWeatherDescription(weatherCode: number, isDay: boolean): WeatherDescription {
	if (!Number.isFinite(weatherCode)) return { label: 'Weather unavailable', icon: Cloud };

	if (weatherCode === 0) {
		return { label: isDay ? 'Sunny day' : 'Clear night', icon: isDay ? Sun : Moon };
	}
	if (weatherCode === 1) {
		return {
			label: isDay ? 'Mostly sunny' : 'Mostly clear',
			icon: isDay ? Sun : Moon
		};
	}
	if (weatherCode === 2) {
		return { label: 'Partly cloudy', icon: CloudSun };
	}
	if (weatherCode === 3) return { label: 'Cloudy', icon: Cloud };
	if (weatherCode === 45 || weatherCode === 48) {
		return { label: 'Fog', icon: CloudFog };
	}
	if ([51, 53, 55, 56, 57].includes(weatherCode)) {
		return { label: 'Drizzle', icon: CloudDrizzle };
	}
	if ([61, 63, 65, 66, 67, 80, 81, 82].includes(weatherCode)) {
		return {
			label: [80, 81, 82].includes(weatherCode) ? 'Chance of rain today' : 'Rainy day',
			icon: CloudRain
		};
	}
	if ([71, 73, 75, 77, 85, 86].includes(weatherCode)) {
		return { label: 'Chance of snow', icon: Cloud };
	}
	if ([95, 96, 99].includes(weatherCode)) {
		return { label: 'Thunderstorms', icon: CloudLightning };
	}

	return { label: 'Variable conditions', icon: Cloud };
}

export function getCachedWeatherSnapshot(): WeatherSnapshot | null {
	if (typeof localStorage === 'undefined') return null;

	try {
		const cached = localStorage.getItem(CACHE_KEY);
		if (!cached) return null;

		const snapshot: unknown = JSON.parse(cached);
		if (isWeatherSnapshot(snapshot)) return snapshot;

		localStorage.removeItem(CACHE_KEY);
		return null;
	} catch (error) {
		console.warn('Unable to read weather cache.', error);
		return null;
	}
}

export function setCachedWeatherSnapshot(snapshot: WeatherSnapshot): void {
	if (typeof localStorage === 'undefined') return;

	try {
		localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
	} catch (error) {
		console.warn('Unable to save weather cache.', error);
	}
}

export function isWeatherSnapshotStale(
	snapshot: WeatherSnapshot,
	now: number = Date.now()
): boolean {
	const fetchedAt = Date.parse(snapshot.fetchedAt);
	return !Number.isFinite(fetchedAt) || now - fetchedAt >= CACHE_TTL_MS;
}

export function requestBrowserGeolocation(): Promise<SavedLocation> {
	if (typeof navigator === 'undefined' || !navigator.geolocation) {
		return Promise.reject(new Error('Location is not available in this browser.'));
	}

	return new Promise((resolve, reject) => {
		navigator.geolocation.getCurrentPosition(
			(position) =>
				resolve({
					name: 'Current location',
					region: '',
					latitude: position.coords.latitude,
					longitude: position.coords.longitude,
					source: 'geolocation'
				}),
			(error) => {
				reject(
					new Error(
						error.code === error.PERMISSION_DENIED
							? 'Location permission was denied.'
							: 'Unable to get your location.'
					)
				);
			},
			{ enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 }
		);
	});
}
