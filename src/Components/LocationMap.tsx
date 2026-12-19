import "leaflet/dist/leaflet.css";
import classNames from "classnames";
import L from "leaflet";
import * as React from "react";
import { styled } from "styled-components";
import type { BaseProps } from "../Types/BaseTypes.ts";

/** The props for the {@link LocationMap} component. */
type LocationMapProps = {
    latitude: number;
    longitude: number;
    /** Occurs when the user clicks the map or drags the marker. */
    onPick: (latitude: number, longitude: number) => void;
    /** The accessible label of the map. */
    label: string;
} & BaseProps;

/**
 * An OpenStreetMap map (Leaflet) with a marker at the coordinates. Clicking the map or dragging the marker picks
 * new coordinates. Leaflet is used directly (BSD-2-Clause) rather than through a React wrapper.
 */
let LocationMap = ({ className, latitude, longitude, onPick, label }: LocationMapProps) => {
    const containerRef = React.useRef<HTMLDivElement>(null);
    const mapRef = React.useRef<L.Map | null>(null);
    const markerRef = React.useRef<L.Marker | null>(null);
    const onPickRef = React.useRef(onPick);
    onPickRef.current = onPick;

    // Create the map once; the coordinates at that time are the initial view.
    // biome-ignore lint/correctness/useExhaustiveDependencies: the later coordinate changes are handled below.
    React.useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }
        const map = L.map(container, { worldCopyJump: true }).setView([latitude, longitude], 8);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 18,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);

        // A CSS-drawn marker: Leaflet's default marker images do not survive bundling without extra setup.
        const icon = L.divIcon({ className: "LocationMap-marker", iconSize: [22, 22], iconAnchor: [11, 11] });
        const marker = L.marker([latitude, longitude], { icon, draggable: true, keyboard: false }).addTo(map);
        marker.on("dragend", () => {
            const p = marker.getLatLng().wrap();
            onPickRef.current(p.lat, p.lng);
        });
        map.on("click", (event: L.LeafletMouseEvent) => {
            const p = event.latlng.wrap();
            onPickRef.current(p.lat, p.lng);
        });

        mapRef.current = map;
        markerRef.current = marker;
        // The map may be created inside an opening modal: measure again when the size settles.
        const observer = new ResizeObserver(() => map.invalidateSize());
        observer.observe(container);
        return () => {
            observer.disconnect();
            map.remove();
            mapRef.current = null;
            markerRef.current = null;
        };
    }, []);

    React.useEffect(() => {
        const map = mapRef.current;
        const marker = markerRef.current;
        if (!map || !marker || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return;
        }
        const target = L.latLng(latitude, longitude);
        if (!marker.getLatLng().equals(target, 1e-7)) {
            marker.setLatLng(target);
        }
        if (!map.getBounds().pad(-0.1).contains(target)) {
            map.panTo(target);
        }
    }, [latitude, longitude]);

    return (
        <div
            className={classNames(LocationMap.name, className)}
            ref={containerRef}
            role="application"
            aria-label={label}
        />
    );
};

LocationMap = styled(LocationMap)`
    height: 300px;
    border-radius: 8px;
    overflow: hidden;
    z-index: 0;
    .LocationMap-marker {
        background: #ff4d4f;
        border: 3px solid #fff;
        border-radius: 50%;
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.4), 0 2px 6px rgba(0, 0, 0, 0.5);
    }
`;

export { LocationMap };
