from __future__ import annotations
from typing import Any, Dict, Optional, Tuple


class State:
    def __init__(self, state: Optional[str] = None, group_name: Optional[str] = None) -> None:
        self._state = state
        self._group_name = group_name

    def __set_name__(self, owner: type, name: str) -> None:
        self._group_name = owner.__name__
        self._state = f"{owner.__name__}:{name}"

    @property
    def state(self) -> str:
        return self._state or ""

    def __str__(self) -> str:
        return self.state

    def __eq__(self, other: object) -> bool:
        if isinstance(other, State):
            return self.state == other.state
        if isinstance(other, str):
            return self.state == other
        return False

    def __hash__(self) -> int:
        return hash(self.state)


class StatesGroup:
    """Base class for aiogram-style FSM state groups."""
    pass


class MemoryStorage:
    def __init__(self) -> None:
        self._states: Dict[Tuple[str, str], Optional[str]] = {}
        self._data: Dict[Tuple[str, str], Dict[str, Any]] = {}

    async def set_state(self, chat_id: str, user: str, state: Optional[State | str]) -> None:
        key = (chat_id, user)
        self._states[key] = state.state if isinstance(state, State) else state

    async def get_state(self, chat_id: str, user: str) -> Optional[str]:
        return self._states.get((chat_id, user))

    async def set_data(self, chat_id: str, user: str, data: Dict[str, Any]) -> None:
        self._data[(chat_id, user)] = dict(data)

    async def update_data(self, chat_id: str, user: str, **kwargs: Any) -> Dict[str, Any]:
        key = (chat_id, user)
        cur = self._data.setdefault(key, {})
        cur.update(kwargs)
        return dict(cur)

    async def get_data(self, chat_id: str, user: str) -> Dict[str, Any]:
        return dict(self._data.get((chat_id, user), {}))

    async def clear(self, chat_id: str, user: str) -> None:
        key = (chat_id, user)
        self._states.pop(key, None)
        self._data.pop(key, None)


class FSMContext:
    def __init__(self, storage: MemoryStorage, chat_id: str, user: str) -> None:
        self._storage = storage
        self.chat_id = chat_id
        self.user = user

    async def set_state(self, state: Optional[State | str]) -> None:
        await self._storage.set_state(self.chat_id, self.user, state)

    async def get_state(self) -> Optional[str]:
        return await self._storage.get_state(self.chat_id, self.user)

    async def set_data(self, data: Dict[str, Any]) -> None:
        await self._storage.set_data(self.chat_id, self.user, data)

    async def update_data(self, **kwargs: Any) -> Dict[str, Any]:
        return await self._storage.update_data(self.chat_id, self.user, **kwargs)

    async def get_data(self) -> Dict[str, Any]:
        return await self._storage.get_data(self.chat_id, self.user)

    async def clear(self) -> None:
        await self._storage.clear(self.chat_id, self.user)
