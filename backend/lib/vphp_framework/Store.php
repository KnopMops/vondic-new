<?php

class Store {
    public string $ns;

    public function __construct(string $ns) {
        $this->ns = $ns;
    }

    public function set(string $key, string $value): void {
        kv_set($this->ns . ":" . $key, $value);
    }

    public function get(string $key): string {
        return kv_get($this->ns . ":" . $key);
    }

    public function del(string $key): void {
        kv_del($this->ns . ":" . $key);
    }

    public function push(string $listKey, string $item): void {
        kv_push($this->ns . ":" . $listKey, $item);
    }

    public function all(string $listKey): array {
        return kv_list($this->ns . ":" . $listKey);
    }

    public function keys(string $subPrefix): array {
        return kv_keys($this->ns . ":" . $subPrefix);
    }

    public function search(string $subPrefix, string $query): array {
        return kv_search($this->ns . ":" . $subPrefix, $query);
    }

    public function save(string $filepath): bool {
        return kv_save($filepath);
    }

    public function load(string $filepath): bool {
        return kv_load($filepath);
    }
}
