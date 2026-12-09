<?php declare(strict_types = 1);
// Dibuja el widget Network (LAKA Soluciones Tecnológicas, GPLv3) con su controlador y su vista reales, sobre las clases
// de la interfaz de Zabbix, pero con una API simulada que devuelve los datos ficticios de fake-zabbix.cjs.
// No se conecta a ningún servidor ni lee credenciales.
//   php render.php <zabbix/ui> <laka-network-switch> <datos.json> <salida.json>

[$_, $ui, $module, $input, $output] = $argv;
$fake = json_decode(file_get_contents($input), true, 512, JSON_THROW_ON_ERROR);

// API simulada: misma interfaz que la de Zabbix (API::Host()->get(...)), con los filtros que usa el widget.
final class FakeApi {
	public function __construct(private string $kind) {}
	public function get(array $o): array {
		global $fake;
		$rows = match ($this->kind) {
			'Host' => $fake['hosts'], 'Item' => $fake['items'], 'Trigger' => $fake['triggers'], 'Problem' => $fake['problems'],
			default => []
		};
		$hostids = isset($o['hostids']) ? array_map('strval', (array) $o['hostids']) : null;
		$out = [];
		foreach ($rows as $row) {
			if ($this->kind === 'Host') {
				if (isset($o['groupids']) && !array_intersect(array_column($row['hostgroups'], 'groupid'), array_map('strval', (array) $o['groupids']))) continue;
				if ($hostids !== null && !in_array($row['hostid'], $hostids, true)) continue;
			}
			elseif ($this->kind === 'Item') {
				if ($hostids !== null && !in_array($row['hostid'], $hostids, true)) continue;
				if (isset($o['itemids']) && !in_array($row['itemid'], array_map('strval', (array) $o['itemids']), true)) continue;
				if (isset($o['search']['key_'])) {
					$hit = false;
					foreach ((array) $o['search']['key_'] as $needle) {
						if (!empty($o['startSearch']) ? str_starts_with($row['key_'], $needle) : str_contains($row['key_'], $needle)) $hit = true;
					}
					if ($hit === !empty($o['excludeSearch'])) continue;
				}
			}
			elseif ($this->kind === 'Trigger') {
				if ($hostids !== null && !array_intersect(array_column($row['hosts'], 'hostid'), $hostids)) continue;
			}
			elseif ($this->kind === 'Problem') {
				if (isset($o['objectids']) && !in_array($row['objectid'], array_map('strval', (array) $o['objectids']), true)) continue;
			}
			$out[] = $row;
		}
		return $out;
	}
}
final class API {
	public static function __callStatic(string $name, array $args): FakeApi { return new FakeApi($name); }
}

// Clases de Zabbix por nombre corto (con o sin espacio de nombres) y clases del módulo por su espacio de nombres.
$classes = [];
foreach (['include/classes', 'app'] as $dir) {
	foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($ui.'/'.$dir, FilesystemIterator::SKIP_DOTS)) as $file) {
		if ($file->getExtension() === 'php' && !str_contains($file->getPathname(), DIRECTORY_SEPARATOR.'scim'.DIRECTORY_SEPARATOR)) {
			$classes[$file->getBasename('.php')] ??= $file->getPathname();
		}
	}
}
spl_autoload_register(static function (string $name) use ($classes, $module): void {
	if (str_starts_with($name, 'Modules\\LakaNetworkSwitch\\')) {
		$rel = str_replace('\\', '/', substr($name, strlen('Modules\\LakaNetworkSwitch\\')));
		$parts = explode('/', $rel);
		$file = $module.'/'.(count($parts) > 1 ? strtolower($parts[0]).'/'.implode('/', array_slice($parts, 1)) : $rel).'.php';
		if (is_file($file)) require_once $file;
		return;
	}
	$short = substr($name, (int) strrpos('\\'.$name, '\\'));
	if (isset($classes[$short])) require_once $classes[$short];
});
require_once $ui.'/include/defines.inc.php';
require_once $ui.'/include/func.inc.php';
require_once $ui.'/include/html.inc.php';
require_once $ui.'/include/gettextwrapper.inc.php';
// Sin base de datos: los ajustes globales que consulta Zabbix al vaciar mensajes quedan con sus valores por defecto.
function DBselect(...$args) { return false; }
function DBfetch($cursor, $convertNulls = true) { return false; }
(new ReflectionProperty(CSettingsHelper::class, 'params_public'))->setValue(null, [CSettingsHelper::SHOW_TECHNICAL_ERRORS => '1']);
// Clave de sesión de relleno para el token CSRF que la vista incrusta (la demo no envía formularios).
(new ReflectionProperty(CSettingsHelper::class, 'params_private'))->setValue(null, ['session_key' => str_repeat('0', 32)]);
CWebUser::$data = ['secret' => 'demo', 'type' => USER_TYPE_ZABBIX_USER, 'debug_mode' => GROUP_DEBUG_MODE_DISABLED, 'lang' => 'es_ES',
	'userid' => '1', 'username' => 'demo', 'theme' => 'blue-theme'];

// Valores de los campos: los predeterminados del formulario real del widget más los del escenario.
function fieldsValues(array $values): array {
	$form = new Modules\LakaNetworkSwitch\Includes\WidgetForm($values, null);
	$form->addFields();
	$fields = $form->getFieldsValues();
	return array_merge($fields, $values);
}

function render(array $widget, array $inputs = []): array {
	$ref = new ReflectionClass(Modules\LakaNetworkSwitch\Actions\WidgetView::class);
	$controller = $ref->newInstanceWithoutConstructor();
	$set = static function (string $class, string $property, $value) use ($controller): void {
		$p = new ReflectionProperty($class, $property); $p->setValue($controller, $value);
	};
	$set(CControllerDashboardWidgetView::class, 'fields_values', fieldsValues($widget['fields']));
	$set(CController::class, 'input', ['name' => $widget['name']] + $inputs);
	$set(CControllerDashboardWidgetView::class, 'widget', null);
	(new ReflectionMethod($controller, 'doAction'))->invoke($controller);
	$data = $controller->getResponse()->getData();
	ob_start();
	(static function (array $data): void { include $GLOBALS['module'].'/views/widget.view.php'; })($data);
	return json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR) + ['data' => $data];
}

$result = [];
foreach ($fake['widgets'] as $widget) {
	$console = render($widget);
	if (!empty($console['data']['message'])) fwrite(STDERR, $widget['id'].': '.$console['data']['message']."\n");
	$entry = ['name' => $widget['name'], 'body' => $console['body'], 'lazy' => $console['data']['lazy'], 'details' => []];
	// En modo resumen el widget pide el detalle de cada equipo al abrirlo: se dibuja aquí por adelantado.
	if ($console['data']['lazy']) {
		foreach ($console['data']['devices'] as $device) {
			$entry['details'][$device['hostid']] = render($widget, ['laka_detail' => $device['hostid']])['body'];
		}
	}
	$result[$widget['id']] = $entry;
}
file_put_contents($output, json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
foreach ($result as $id => $entry) printf("%s: %d KB, %d detalles\n", $id, strlen($entry['body']) / 1024, count($entry['details']));
