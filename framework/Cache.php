<?php

class Cache {
    public string $prefix;
    public int $defaultTtl;

    public function __construct(string $prefix, int $defaultTtl) {
        $this->prefix = $prefix;
        $this->defaultTtl = $defaultTtl;
    }

    public function set(string $key, string $value, int $ttlSec): void {
        cache_set($this->prefix . ":" . $key, $value, $ttlSec);
    }

    public function put(string $key, string $value): void {
        cache_set($this->prefix . ":" . $key, $value, $this->defaultTtl);
    }

    public function get(string $key): string {
        return cache_get($this->prefix . ":" . $key);
    }

    public function forget(string $key): void {
        cache_del($this->prefix . ":" . $key);
    }
}
