import type { Component } from 'svelte';

export interface SavedLocation {
	name: string;
	region: string;
	latitude: number;
	longitude: number;
	source: 'default' | 'geolocation';
}

export interface CurrentWeather {
	temperatureC: number;
	apparentTemperatureC: number;
	humidity: number;
	weatherCode: number;
	isDay: boolean;
	uvIndex: number | null;
	visibilityKm: number | null;
	windSpeedKmh: number | null;
}

export interface DailyForecastItem {
	date: string;
	weatherCode: number;
	tempMaxC: number;
	tempMinC: number;
	precipitationProbabilityMax: number | null;
}

export interface WeatherSnapshot {
	location: SavedLocation;
	fetchedAt: string;
	current: CurrentWeather;
	daily: DailyForecastItem[];
}

export interface WeatherData {
	fetchedAt: string;
	current: CurrentWeather;
	daily: DailyForecastItem[];
}

export interface WeatherDescription {
	label: string;
	icon: Component;
}
