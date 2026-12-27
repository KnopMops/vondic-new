@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

set CMD=%1
set TYPE=%2
set NAME=%3

if "%CMD%"=="" goto :help
if /i "%CMD%"=="g" goto :generate
if /i "%CMD%"=="generate" goto :generate
goto :help

:generate
if "%TYPE%"=="" goto :help
if "%NAME%"=="" goto :help

if /i "%TYPE%"=="module" goto :gen_module
if /i "%TYPE%"=="model" goto :gen_model
if /i "%TYPE%"=="service" goto :gen_service
if /i "%TYPE%"=="controller" goto :gen_controller
goto :help

:gen_model
if not exist "backend\models" mkdir "backend\models"
set FILE=backend\models\%NAME%Model.php
(
echo ^<?php
echo.
echo class %NAME%Model {
echo     public string $id;
echo.
echo     public function __construct(string $id^) {
echo         $this-^>id = $id;
echo     }
echo.
echo     public function toJson(^): string {
echo         return json_encode([
echo             "id" =^> $this-^>id
echo         ]^);
echo     }
echo }
) > "%FILE%"
echo [vphp-cli] Создана модель: %FILE%
echo   Добавь в backend\index.php: require_once "models/%NAME%Model.php";
goto :eof

:gen_service
if not exist "backend\modules\%NAME%" mkdir "backend\modules\%NAME%"
set SFILE=backend\modules\%NAME%\%NAME%.service.php
(
echo ^<?php
echo.
echo function %NAME%_service_list(^): string {
echo     $q = orm_table("%NAME%"^);
echo     return $q-^>selectJson(^);
echo }
) > "%SFILE%"
echo [vphp-cli] Создан сервис: %SFILE%
goto :eof

:gen_controller
if not exist "backend\modules\%NAME%" mkdir "backend\modules\%NAME%"
set CFILE=backend\modules\%NAME%\%NAME%.controller.php
(
echo ^<?php
echo.
echo require_once "%NAME%.service.php";
echo.
echo function %NAME%_controller_list(Request $req^): string {
echo     return %NAME%_service_list(^);
echo }
) > "%CFILE%"
echo [vphp-cli] Создан контроллер: %CFILE%
echo   Добавь в backend\index.php: require_once "modules/%NAME%/%NAME%.controller.php";
goto :eof

:gen_module
call :gen_service
call :gen_controller
echo [vphp-cli] Модуль "%NAME%" готов!
goto :eof

:help
echo VPHP CLI Generator (в стиле NestJS)
echo.
echo Использование:
echo   vphp-cli g module ^<name^>      - Создать модуль (service + controller^) в backend\modules\^<name^>\
echo   vphp-cli g model ^<Name^>       - Создать модель ^<Name^>Model.php в backend\models\
echo   vphp-cli g service ^<name^>     - Создать только сервис
echo   vphp-cli g controller ^<name^>  - Создать только контроллер
echo.
echo Пример:
echo   vphp-cli g module friends
echo   vphp-cli g model Friend
goto :eof
